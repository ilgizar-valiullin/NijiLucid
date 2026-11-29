// Shader backend 'src/engines/anime4k/backend.ts' is superseded by the ONNX Runtime Web backend.
// Retained as a thin alias so residual type imports keep compiling.
import { onnxBackend } from '../../onnx/onnx-backend';

export const anime4kBackend = onnxBackend;
