import {createContext} from 'react';
import {defaultCreaseDisplay,readCreaseDisplay} from './creaseDisplay';
import {defaultGridAppearance,readGridAppearance} from './gridAppearance';
import {readDisplayLayers} from './displayLayers';
import type {WorkspaceStyleScope} from './workspaceStyle';
import {readTheme} from './theme';

export function readCanvasStyle(workspace:WorkspaceStyleScope){
  return {
    theme:readTheme(undefined,workspace),
    creaseDisplay:readCreaseDisplay(undefined,workspace),
    gridAppearance:readGridAppearance(undefined,workspace),
    displayLayers:readDisplayLayers(undefined,workspace),
  };
}

export type DiagramCanvasStyle=Pick<ReturnType<typeof readCanvasStyle>,'creaseDisplay'|'gridAppearance'|'theme'>;
export const defaultDiagramCanvasStyle:DiagramCanvasStyle={
  creaseDisplay:defaultCreaseDisplay(),gridAppearance:defaultGridAppearance(),theme:'light',
};
// A detached CP window receives this context with its source step. It can
// render before the desktop preference service is available in that window.
export const DiagramCanvasStyleContext=createContext(defaultDiagramCanvasStyle);
const defaultGeometryGrid={color:'var(--line,#d9e1db)',width:.6};
export const GeometryGridStyleContext=createContext(defaultGeometryGrid);
export function geometryGridStyle(appearance:DiagramCanvasStyle['gridAppearance']){
  const defaults=defaultDiagramCanvasStyle.gridAppearance;
  return {
    color:appearance.gridColor===defaults.gridColor ? defaultGeometryGrid.color : appearance.gridColor,
    width:appearance.lineWidth===defaults.lineWidth ? defaultGeometryGrid.width : appearance.lineWidth,
  };
}
