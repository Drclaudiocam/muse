package com.muse.charmdock;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.media.ToneGenerator;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.os.BatteryManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognizerIntent;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Log;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import androidx.activity.EdgeToEdge;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONObject;
import org.vosk.Model;
import org.vosk.Recognizer;
import org.vosk.android.RecognitionListener;
import org.vosk.android.SpeechService;
import org.vosk.android.StorageService;

public class MainActivity extends BridgeActivity {
    private static final String TAG = "MuseVosk";
    private static final int REQUEST_RECORD_AUDIO = 1001;
    private static final long COMMAND_SILENCE_TIMEOUT_MS = 6500L;
    private static final String WAKE_GRAMMAR =
            "[\"robô\", \"ei robô\", \"oi robô\", \"olá robô\", \"[unk]\"]";
    private static final Pattern WAKE_PATTERN = Pattern.compile(
            "\\b(robô|robo)\\b",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );
    private static final Pattern LEADING_WAKE_STRIP = Pattern.compile(
            "^(?:(?:ei|oi|olá|ola)\\s+)?rob[oô][\\s,.:;-]*",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private Runnable commandTimeoutRunnable;

    private ToneGenerator wakeToneGenerator;
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private ActivityResultLauncher<Intent> voiceLauncher;

    private Model voskModel;
    private SpeechService speechService;
    private boolean wakeWordEnabled = true;
    private boolean awaitingCommand = false;
    private long activeSessionId = 0L;
    private int currentBrightnessPercent = -1;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        tts = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS) {
                int res = tts.setLanguage(new Locale("pt", "BR"));
                ttsReady = res != TextToSpeech.LANG_MISSING_DATA && res != TextToSpeech.LANG_NOT_SUPPORTED;
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override
                    public void onStart(String utteranceId) {
                        setVoskPaused(true);
                    }

                    @Override
                    public void onDone(String utteranceId) {
                        setVoskPaused(false);
                        dispatchJs("window.__onMuseSpeakDone && window.__onMuseSpeakDone();");
                    }

                    @Override
                    public void onError(String utteranceId) {
                        setVoskPaused(false);
                        dispatchJs("window.__onMuseSpeakDone && window.__onMuseSpeakDone();");
                    }
                });
            }
        });

        voiceLauncher = registerForActivityResult(
                new ActivityResultContracts.StartActivityForResult(),
                result -> {
                    setVoskPaused(false);
                    if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
                        ArrayList<String> matches = result.getData().getStringArrayListExtra(
                                RecognizerIntent.EXTRA_RESULTS
                        );
                        if (matches != null && !matches.isEmpty()) {
                            String text = matches.get(0);
                            dispatchJs("window.__onMuseVoiceResult && window.__onMuseVoiceResult(" + JSONObject.quote(text) + ");");
                            return;
                        }
                    }
                    dispatchJs("window.__onMuseVoiceError && window.__onMuseVoiceError('Nenhuma fala reconhecida.');");
                }
        );

        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().addJavascriptInterface(new MuseAndroidBridge(), "MuseAndroid");
        }

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(
                    this,
                    new String[] { Manifest.permission.RECORD_AUDIO },
                    REQUEST_RECORD_AUDIO
            );
        } else {
            initVoskModel();
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQUEST_RECORD_AUDIO && grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
            initVoskModel();
        }
    }

    private void initVoskModel() {
        if (voskModel != null) return;
        StorageService.unpack(
                this,
                "model-pt",
                "model",
                model -> {
                    this.voskModel = model;
                    Log.d(TAG, "Vosk model unpacked successfully");
                    if (wakeWordEnabled) {
                        startVoskService(false);
                    }
                    dispatchJs("window.__onMuseWakeReady && window.__onMuseWakeReady(true);");
                },
                exception -> {
                    Log.e(TAG, "Vosk unpack failed", exception);
                    dispatchJs("window.__onMuseWakeReady && window.__onMuseWakeReady(false);");
                }
        );
    }

    private void cancelCommandTimeout() {
        if (commandTimeoutRunnable != null) {
            mainHandler.removeCallbacks(commandTimeoutRunnable);
            commandTimeoutRunnable = null;
        }
    }

    private void scheduleCommandTimeout(final long sessionId) {
        cancelCommandTimeout();
        commandTimeoutRunnable = () -> {
            if (sessionId != activeSessionId || !awaitingCommand) return;
            Log.d(TAG, "Command silence timeout reached, returning to wake mode");
            dispatchJs("window.__onMuseWakeTimeout && window.__onMuseWakeTimeout();");
            if (wakeWordEnabled) {
                startVoskService(false);
            } else {
                stopWakeWordService();
            }
        };
        mainHandler.postDelayed(commandTimeoutRunnable, COMMAND_SILENCE_TIMEOUT_MS);
    }

    private synchronized void startVoskService(boolean fullCommandMode) {
        if (voskModel == null) return;
        activeSessionId++;
        final long sessionId = activeSessionId;
        stopWakeWordService();

        try {
            awaitingCommand = fullCommandMode;
            Recognizer rec = fullCommandMode
                    ? new Recognizer(voskModel, 16000.0f)
                    : new Recognizer(voskModel, 16000.0f, WAKE_GRAMMAR);
            speechService = new SpeechService(rec, 16000.0f);
            speechService.startListening(new VoskSessionListener(sessionId, fullCommandMode));
            Log.d(TAG, "Vosk started (session=" + sessionId + ", fullCommandMode=" + fullCommandMode + ")");

            if (fullCommandMode) {
                scheduleCommandTimeout(sessionId);
            }
        } catch (IOException e) {
            Log.e(TAG, "Failed to start Vosk SpeechService", e);
        }
    }

    private synchronized void stopWakeWordService() {
        cancelCommandTimeout();
        if (speechService != null) {
            speechService.stop();
            speechService.shutdown();
            speechService = null;
        }
        awaitingCommand = false;
    }

    private void setVoskPaused(boolean paused) {
        if (speechService != null) {
            speechService.setPause(paused);
        }
    }

    private String extractVoskField(String json, String field) {
        if (json == null || json.isEmpty()) return "";
        try {
            JSONObject obj = new JSONObject(json);
            return obj.optString(field, "").trim();
        } catch (Exception e) {
            return "";
        }
    }

    private void playWakeBeep() {
        try {
            if (wakeToneGenerator == null) {
                wakeToneGenerator = new ToneGenerator(AudioManager.STREAM_MUSIC, 65);
            }
            wakeToneGenerator.startTone(ToneGenerator.TONE_PROP_BEEP, 130);
        } catch (Exception ignored) {
        }
    }

    private void resetToWakeMode() {
        dispatchJs("window.__onMuseWakeTimeout && window.__onMuseWakeTimeout();");
        mainHandler.post(() -> {
            if (wakeWordEnabled) {
                startVoskService(false);
            } else {
                stopWakeWordService();
            }
        });
    }

    private void triggerWakeWord() {
        Log.d(TAG, "Wake word detected! Switching to fullCommandMode");
        playWakeBeep();
        dispatchJs("window.__onMuseWakeWord && window.__onMuseWakeWord();");
        mainHandler.post(() -> startVoskService(true));
    }

    private class VoskSessionListener implements RecognitionListener {
        private final long sessionId;
        private final boolean commandMode;

        VoskSessionListener(long sessionId, boolean commandMode) {
            this.sessionId = sessionId;
            this.commandMode = commandMode;
        }

        private boolean isStale() {
            return sessionId != activeSessionId;
        }

        @Override
        public void onPartialResult(String hypothesis) {
            if (isStale()) return;
            String partial = extractVoskField(hypothesis, "partial");
            if (partial.isEmpty()) return;

            if (commandMode) {
                // User started speaking: cancel the 6.5s initial silence timeout
                cancelCommandTimeout();
                return;
            }

            Matcher matcher = WAKE_PATTERN.matcher(partial);
            if (matcher.find()) {
                activeSessionId++; // Invalidate this wake session immediately so stop() won't emit stale results
                triggerWakeWord();
            }
        }

        @Override
        public void onResult(String hypothesis) {
            if (isStale()) return;
            String text = extractVoskField(hypothesis, "text");
            if (text.isEmpty() || "[unk]".equals(text)) return;
            Log.d(TAG, "onResult (session=" + sessionId + ", commandMode=" + commandMode + "): " + text);

            if (commandMode) {
                cancelCommandTimeout();
                String cleaned = LEADING_WAKE_STRIP.matcher(text).replaceFirst("").trim();
                if (cleaned.isEmpty()) {
                    // User only repeated the wake word; keep waiting with fresh timeout
                    scheduleCommandTimeout(sessionId);
                    return;
                }
                activeSessionId++;
                dispatchJs("window.__onMuseVoiceResult && window.__onMuseVoiceResult(" + JSONObject.quote(cleaned) + ");");
                mainHandler.post(() -> {
                    if (wakeWordEnabled) {
                        startVoskService(false);
                    } else {
                        stopWakeWordService();
                    }
                });
                return;
            }

            Matcher matcher = WAKE_PATTERN.matcher(text);
            if (matcher.find()) {
                activeSessionId++;
                triggerWakeWord();
            }
        }

        @Override
        public void onFinalResult(String hypothesis) {
            if (isStale()) return;
            onResult(hypothesis);
        }

        @Override
        public void onError(Exception exception) {
            if (isStale()) return;
            Log.e(TAG, "Vosk error", exception);
            if (commandMode) {
                resetToWakeMode();
            }
        }

        @Override
        public void onTimeout() {
            if (isStale()) return;
            if (commandMode) {
                resetToWakeMode();
            }
        }
    }

    private void dispatchJs(String script) {
        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().post(() -> this.bridge.getWebView().evaluateJavascript(script, null));
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        if (wakeWordEnabled && voskModel != null && speechService == null) {
            startVoskService(false);
        }
    }

    @Override
    public void onDestroy() {
        stopWakeWordService();
        if (wakeToneGenerator != null) {
            wakeToneGenerator.release();
            wakeToneGenerator = null;
        }
        if (tts != null) {
            tts.stop();
            tts.shutdown();
        }
        super.onDestroy();
    }

    public class MuseAndroidBridge {
        @JavascriptInterface
        public void setWakeWordEnabled(boolean enabled) {
            runOnUiThread(() -> {
                wakeWordEnabled = enabled;
                if (enabled) {
                    if (voskModel != null) {
                        if (speechService == null) {
                            startVoskService(false);
                        }
                    } else {
                        initVoskModel();
                    }
                } else {
                    stopWakeWordService();
                }
            });
        }

        @JavascriptInterface
        public void startVoiceRecognition() {
            runOnUiThread(() -> {
                if (tts != null) tts.stop();
                if (voskModel != null) {
                    triggerWakeWord();
                    return;
                }
                try {
                    stopWakeWordService();
                    Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR");
                    intent.putExtra(RecognizerIntent.EXTRA_PROMPT, "Fale com o Muse Charm...");
                    voiceLauncher.launch(intent);
                } catch (Exception e) {
                    dispatchJs("window.__onMuseVoiceError && window.__onMuseVoiceError('Reconhecimento de voz indisponível neste aparelho.');");
                }
            });
        }

        @JavascriptInterface
        public void openGoogleAssistant() {
            runOnUiThread(() -> {
                stopWakeWordService();
                try {
                    Intent intent = new Intent(Intent.ACTION_VOICE_COMMAND);
                    intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(intent);
                } catch (Exception e) {
                    try {
                        Intent fallback = getPackageManager().getLaunchIntentForPackage("com.google.android.googlequicksearchbox");
                        if (fallback != null) {
                            fallback.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(fallback);
                        }
                    } catch (Exception ignored) {
                    }
                }
            });
        }

        @JavascriptInterface
        public void speak(String text) {
            if (tts != null && ttsReady && text != null && !text.isEmpty()) {
                setVoskPaused(true);
                tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "muse_tts");
            } else {
                dispatchJs("window.__onMuseSpeakDone && window.__onMuseSpeakDone();");
            }
        }

        @JavascriptInterface
        public void stopSpeaking() {
            if (tts != null) {
                tts.stop();
            }
            setVoskPaused(false);
        }

        @JavascriptInterface
        public void setScreenBrightness(float brightness) {
            runOnUiThread(() -> {
                WindowManager.LayoutParams lp = getWindow().getAttributes();
                lp.screenBrightness = brightness;
                getWindow().setAttributes(lp);
                currentBrightnessPercent = brightness < 0 ? -1 : Math.round(brightness * 100f);
            });
        }

        @JavascriptInterface
        public void setBrightnessPercent(int percent) {
            runOnUiThread(() -> {
                WindowManager.LayoutParams lp = getWindow().getAttributes();
                if (percent < 0) {
                    lp.screenBrightness = -1.0f;
                    currentBrightnessPercent = -1;
                } else {
                    int clamped = Math.max(4, Math.min(100, percent));
                    lp.screenBrightness = clamped / 100.0f;
                    currentBrightnessPercent = clamped;
                }
                getWindow().setAttributes(lp);
            });
        }

        @JavascriptInterface
        public void setVolumePercent(int percent) {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return;
            int maxVol = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
            int clamped = Math.max(0, Math.min(100, percent));
            int target = Math.round((clamped / 100.0f) * maxVol);
            am.setStreamVolume(AudioManager.STREAM_MUSIC, target, 0);
        }

        @JavascriptInterface
        public void playTimerChime() {
            try {
                if (wakeToneGenerator == null) {
                    wakeToneGenerator = new ToneGenerator(AudioManager.STREAM_MUSIC, 80);
                }
                wakeToneGenerator.startTone(ToneGenerator.TONE_CDMA_ALERT_CALL_GUARD, 600);
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public String getDeviceStatus() {
            JSONObject obj = new JSONObject();
            try {
                Intent batIntent = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
                int level = batIntent != null ? batIntent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) : -1;
                int scale = batIntent != null ? batIntent.getIntExtra(BatteryManager.EXTRA_SCALE, 100) : 100;
                int status = batIntent != null ? batIntent.getIntExtra(BatteryManager.EXTRA_STATUS, -1) : -1;
                int tempTenths = batIntent != null ? batIntent.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) : 0;
                int batPct = (level >= 0 && scale > 0) ? Math.round((level * 100f) / scale) : -1;
                boolean charging = status == BatteryManager.BATTERY_STATUS_CHARGING
                        || status == BatteryManager.BATTERY_STATUS_FULL;

                obj.put("batteryLevel", batPct);
                obj.put("isCharging", charging);
                obj.put("batteryTempC", Math.round(tempTenths / 10.0));

                AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
                int volPct = 50;
                if (am != null) {
                    int maxVol = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
                    int curVol = am.getStreamVolume(AudioManager.STREAM_MUSIC);
                    volPct = maxVol > 0 ? Math.round((curVol * 100f) / maxVol) : 0;
                }
                obj.put("volumePercent", volPct);
                obj.put("brightnessPercent", currentBrightnessPercent);

                String netType = "Offline";
                String wifiName = "";
                int wifiStrength = 0;

                ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
                NetworkInfo activeNet = cm != null ? cm.getActiveNetworkInfo() : null;
                if (activeNet != null && activeNet.isConnected()) {
                    if (activeNet.getType() == ConnectivityManager.TYPE_WIFI) {
                        netType = "Wi-Fi";
                        WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                        if (wm != null) {
                            WifiInfo info = wm.getConnectionInfo();
                            if (info != null) {
                                wifiStrength = WifiManager.calculateSignalLevel(info.getRssi(), 101);
                                String ssid = info.getSSID();
                                if (ssid != null && !ssid.equals("<unknown ssid>")) {
                                    wifiName = ssid.replace("\"", "");
                                }
                            }
                        }
                    } else if (activeNet.getType() == ConnectivityManager.TYPE_MOBILE) {
                        netType = "Dados móveis";
                    } else {
                        netType = "Online";
                    }
                }

                obj.put("networkType", netType);
                obj.put("wifiName", wifiName);
                obj.put("wifiStrength", wifiStrength);
            } catch (Exception ignored) {
            }
            return obj.toString();
        }
    }
}
