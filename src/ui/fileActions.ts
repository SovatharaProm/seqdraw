import { requestFit } from '../lib/fit';
import { download, pdfBlob, pngBlob, projectBlob, svgString } from '../io/export';
import { PROJECT_EXT, baseName, openFile } from '../io/project';
import { SHARE_SAFE_LENGTH, isShareHash, readShareHash, shareLink } from '../io/share';
import { isBlankDiagram } from '../core/diagram';
import { activeIndex, activePageName, blankPage, isBlankProject, loadProject, pagesData, usePages, type Project } from '../state/pages';
import { current as S, settledLayout } from '../state/store';
import { getEditorView } from '../editor/CodeEditor';
import { usePanel } from '../state/panel';
import { diagramTheme, diagramThemeId } from '../state/appearance';
import { toast } from '../state/toast';

const project = (): Project => {
  S();
  return { theme: diagramThemeId(), pages: pagesData(), active: activeIndex() };
};
const page = (): Project => ({ theme: diagramThemeId(), pages: [{ name: activePageName(), code: S().code, overrides: S().overrides }] });
const exportName = () => {
  const { fileName } = S();
  return usePages.getState().pages.length > 1 ? `${fileName}-${activePageName().replace(/[\\/:*?"<>|\s]+/g, '-')}` : fileName;
};
const theme = diagramTheme;

type SaveHandle = { createWritable(): Promise<{ write(b: Blob): Promise<void>; close(): Promise<void> }>; name: string };
let saveHandle: SaveHandle | null = null;
const fsApi = window as unknown as {
  showSaveFilePicker?: (o: object) => Promise<SaveHandle>;
};

function confirmDiscard(): boolean {
  return !S().dirty || window.confirm('You have unsaved changes. Discard them?');
}

export function newPage(code = '', name?: string, mode?: 'draw' | 'code') {
  if (mode) usePanel.getState().setOpen(mode === 'code');
  usePages.getState().place({ name, code });
  if (mode === 'code') requestAnimationFrame(() => getEditorView()?.focus());
}

export function newProject() {
  if (!confirmDiscard()) return;
  saveHandle = null;
  loadProject({ pages: [blankPage()] }, 'untitled');
  requestAnimationFrame(requestFit);
}

export async function loadFile(file: File) {
  if (!confirmDiscard()) return;
  try {
    const data = await openFile(file);
    saveHandle = null;
    loadProject(data, baseName(file.name));
    requestAnimationFrame(requestFit);
    toast(`Opened ${file.name}`);
  } catch (e) {
    toast((e as Error).message, 'error');
  }
}

export function openDialog() {
  const input = Object.assign(document.createElement('input'), {
    type: 'file',
    accept: `${PROJECT_EXT},.json,.mmd,.mermaid,.md,.txt,.svg,.png`,
  });
  input.onchange = () => input.files?.[0] && loadFile(input.files[0]);
  input.click();
}

export async function save(saveAs = false) {
  const blob = projectBlob(project());
  const name = `${S().fileName}${PROJECT_EXT}`;
  try {
    if (fsApi.showSaveFilePicker) {
      if (!saveHandle || saveAs)
        saveHandle = await fsApi.showSaveFilePicker({
          suggestedName: name,
          types: [{ description: 'SeqDraw diagram', accept: { 'application/json': [PROJECT_EXT] } }],
        });
      const w = await saveHandle.createWritable();
      await w.write(blob);
      await w.close();
      S().setFileName(baseName(saveHandle.name));
    } else download(blob, name);
    S().markSaved();
    toast('Saved to your computer');
  } catch (e) {
    if ((e as Error).name !== 'AbortError') toast(`Save failed: ${(e as Error).message}`, 'error');
  }
}

export type ExportFormat = 'svg' | 'png' | 'png-transparent' | 'pdf' | 'pdf-all' | 'mmd' | 'copy-code' | 'copy-markdown' | 'copy-svg' | 'copy-link';

export async function exportAs(format: ExportFormat, opts: { embed: boolean; scale: number }) {
  const { code } = S();
  const fileName = exportName();
  const layout = S().flowLayout ?? S().layout;
  const embed = opts.embed ? page() : undefined;
  try {
    switch (format) {
      case 'svg':
        return download(svgString(layout, theme(), { embed }), `${fileName}.svg`, 'image/svg+xml');
      case 'png':
      case 'png-transparent':
        return download(await pngBlob(layout, theme(), { scale: opts.scale, transparent: format === 'png-transparent', embed }), `${fileName}.png`);
      case 'pdf':
        return download(await pdfBlob([layout], theme()), `${fileName}.pdf`);
      case 'pdf-all': {
        const pages = pagesData().filter((p) => !isBlankDiagram(p.code));
        if (!pages.length) return toast('Every page is empty, so there is nothing to export.', 'error');
        return download(await pdfBlob(await Promise.all(pages.map(settledLayout)), theme()), `${S().fileName}.pdf`);
      }
      case 'copy-link': {
        const link = await shareLink(project(), location.href);
        await navigator.clipboard.writeText(link);
        return link.length > SHARE_SAFE_LENGTH
          ? toast(`Link copied, but it is ${link.length.toLocaleString()} characters long. Some chat apps cut long links off, so send the ${PROJECT_EXT} file if it does not open.`, 'error')
          : toast('Share link copied. Anyone who opens it gets their own copy of every page.');
      }
      case 'mmd':
        return download(code + '\n', `${fileName}.mmd`);
      case 'copy-code':
        await navigator.clipboard.writeText(code);
        return toast('Mermaid code copied');
      case 'copy-markdown':
        await navigator.clipboard.writeText('```mermaid\n' + code + '\n```\n');
        return toast('Markdown snippet copied — paste it into GitHub, GitLab, Notion…');
      case 'copy-svg':
        await navigator.clipboard.writeText(svgString(layout, theme()));
        return toast('SVG markup copied');
    }
  } catch (e) {
    toast(`Export failed: ${(e as Error).message}`, 'error');
  }
}

export async function openSharedLink() {
  const { hash } = location;
  if (!isShareHash(hash)) return;
  history.replaceState(null, '', location.pathname + location.search);
  const shared = await readShareHash(hash);
  if (!shared) return toast('That share link is damaged or incomplete, so nothing was opened.', 'error');
  if (isBlankProject()) {
    saveHandle = null;
    loadProject(shared, 'shared');
  } else usePages.getState().append(shared.pages);
  requestAnimationFrame(requestFit);
  toast(shared.pages.length === 1 ? 'Opened the shared diagram' : `Opened ${shared.pages.length} shared pages`);
}
