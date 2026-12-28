import {unitPaperSide} from '../../app/hydrangeaLibrary';
import FlatLayersDialog,{type Props as LayerProps} from '../FlatLayersDialog';

type Props=Pick<LayerProps,'result'|'side'|'close'|'apply'>&{swapSides?:boolean};

export default function HydrangeaLayersDialog({swapSides,...props}:Props){
  return <FlatLayersDialog {...props} resolveSide={side=>unitPaperSide(side,swapSides)}/>;
}
