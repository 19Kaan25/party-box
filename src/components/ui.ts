/** Gemeinsame Tailwind-Klassen für Account und Freunde. text-base: darunter zoomt das iPhone beim Tippen ins Feld. */
const PRESS = 'transition-[background-color,scale] duration-150 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:active:scale-100';
export const FIELD = 'h-12 w-full min-w-0 rounded-xl border border-slate-600 bg-slate-900 px-4 text-base text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-400';
export const PRIMARY = `min-h-12 rounded-xl bg-violet-600 px-5 font-bold text-white hover:bg-violet-500 disabled:bg-slate-700 disabled:text-slate-400 ${PRESS}`;
export const SECONDARY = `min-h-11 rounded-xl bg-slate-700 px-4 font-bold text-white hover:bg-slate-600 disabled:text-slate-400 ${PRESS}`;
export const ICON = `flex size-11 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-slate-700 disabled:opacity-40 ${PRESS}`;
export const LINK = 'min-h-11 px-2 font-medium text-slate-300 underline underline-offset-4 hover:text-white';
