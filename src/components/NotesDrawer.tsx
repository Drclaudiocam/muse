import { useState } from 'react';
import { NotePencil, Plus, Trash, X } from '@phosphor-icons/react';
import type { NoteItem } from '../types';

interface NotesDrawerProps {
  open: boolean;
  notes: NoteItem[];
  onClose: () => void;
  onAddNote: (text: string) => void;
  onDeleteNote: (id: string) => void;
}

export function NotesDrawer({
  open,
  notes,
  onClose,
  onAddNote,
  onDeleteNote,
}: NotesDrawerProps) {
  const [draft, setDraft] = useState('');

  if (!open) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    onAddNote(clean);
    setDraft('');
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-3">
      <div className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/10 bg-[#141719] p-4 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-emerald-400">
            <NotePencil size={20} weight="bold" />
            <h2 className="font-mono text-sm font-semibold tracking-wider uppercase">
              Notas Rápidas
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-zinc-400 hover:bg-white/5 hover:text-white"
            aria-label="Fechar notas"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={submit} className="mb-4 flex gap-2">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Digite uma nota ou lembrete..."
            className="flex-1 rounded-xl border border-white/10 bg-[#0b0d0e] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-400/60 focus:outline-none"
          />
          <button
            type="submit"
            className="tactile-key flex items-center justify-center rounded-xl bg-emerald-500 px-3.5 text-zinc-950"
            aria-label="Adicionar nota"
          >
            <Plus size={20} weight="bold" />
          </button>
        </form>

        <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
          {notes.length === 0 ? (
            <p className="py-6 text-center text-xs text-zinc-500">
              Nenhuma nota ainda. Fale &quot;anotar comprar café&quot; ou adicione acima.
            </p>
          ) : (
            notes.map((note) => (
              <div
                key={note.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-white/5 bg-[#0e1012] px-3.5 py-2.5"
              >
                <div>
                  <p className="text-sm text-zinc-100">{note.text}</p>
                  <span className="font-mono text-[10px] text-zinc-500">{note.createdAt}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteNote(note.id)}
                  className="rounded-lg p-1.5 text-zinc-500 hover:bg-rose-500/10 hover:text-rose-400"
                  aria-label="Excluir nota"
                >
                  <Trash size={16} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

