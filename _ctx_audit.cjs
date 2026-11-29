const fs=require('fs');
const c=fs.readFileSync('src/core/renderer/index.ts','utf8');
// every getCurrentTexture site + every context.configure + every recoverFromDeviceLoss reconfigure + destroy/unconfigure
const lines=c.split('\n');
lines.forEach((l,i)=>{const n=i+1;if(/getCurrentTexture|context\.configure|unconfigure|canvas\.getContext\('webgpu'\)|createRenderPipeline|buildPipelines\(|this\.context\s*=|recoverFromDeviceLoss/.test(l))if(/getCurrentTexture|context\.configure|unconfigure|recoverFromDeviceLoss|this\.context\s*=/.test(l))console.log(n+': '+l.trim().slice(0,160));});
