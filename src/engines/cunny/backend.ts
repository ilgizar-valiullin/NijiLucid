// Shader backend 'src/engines/cunny/backend.ts' is superseded by the ONNX Runtime Web backend.
// Retained as a thin alias so residual type imports keep compiling.
import { onnxBackend } from '../../onnx/onnx-backend';

export const cunnyBackend = onnxBackend;
