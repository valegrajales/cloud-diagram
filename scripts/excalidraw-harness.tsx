import React from 'react';
import { createRoot } from 'react-dom/client';
import { Excalidraw, serializeAsJSON, loadFromBlob } from '@excalidraw/excalidraw';
import '@excalidraw/excalidraw/index.css';
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types';

declare global {
  interface Window {
    editor: ExcalidrawImperativeAPI;
    serializeScene: typeof serializeAsJSON;
    reopenScene: typeof loadFromBlob;
  }
}
window.serializeScene = serializeAsJSON;
window.reopenScene = loadFromBlob;
const initialData = fetch('/scene.excalidraw').then(response => response.json());
createRoot(document.getElementById('root')!).render(<Excalidraw initialData={initialData}
  excalidrawAPI={api => { window.editor = api; }} autoFocus />);
