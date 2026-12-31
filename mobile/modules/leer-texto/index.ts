import { requireOptionalNativeModule } from 'expo';

export type Renglon = { t: string; x: number; y: number; h: number; a: number };
/** null donde no existe el lector (por ahora, iOS y web). */
export default requireOptionalNativeModule<{ leer(uri: string): Promise<Renglon[]> }>('LeerTexto');
