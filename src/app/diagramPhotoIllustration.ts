import {prepareDiagramImage,type PreparedDiagramImage} from './diagramImageImport';
import {parsePhotoIllustration,photoIllustrationSVG} from './photoIllustrationArtwork';
import {rasterizeDiagramThumbnail} from './diagramThumbnailRaster';

export async function preparePhotoIllustrationImage(svg:string,name:string,signal?:AbortSignal):Promise<PreparedDiagramImage>{
  signal?.throwIfAborted();
  const photoIllustration=parsePhotoIllustration(svg),{width,height}=photoIllustration.box;
  const scale=Math.min(1,1600/Math.max(width,height));
  const preview=await rasterizeDiagramThumbnail(photoIllustrationSVG(photoIllustration,0,0,width,height),
    {width:width*scale,height:height*scale,signal});
  const raster=await prepareDiagramImage(new File([preview],name,{type:'image/png'}),signal);
  return {...raster,photoIllustration};
}
