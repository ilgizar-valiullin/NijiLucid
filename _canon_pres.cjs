const fs = require('fs');

// Rewrite effect-presentation.ts with the ORIGINAL-style summarizeEffectChain
// (descriptors: EffectDescriptor[], callback: (e) => string): string, plus the
// presentation group functions, so the existing tests + modes-section compile
// unchanged. The ONNX backend is still the only registered backend; groups just
// collapse to 'all' | 'onnx'.
(() => {
  const p = 'src/ui/options/modules/effect-presentation.ts';
  const content = `import type { EffectDescriptor, EnhancementEffect } from '../../../types';

export type EffectBrowserBackendId = 'all' | 'onnx';

export interface EffectPresentationItem {
  descriptor: EffectDescriptor;
  backendLabel: string;
  groupLabel: string;
  dimensionLabel: string;
  searchText: string;
  sortKey: string;
}

export interface EffectPresentationGroup {
  label: string;
  items: EffectPresentationItem[];
}

const backendOrder: Record<string, number> = { all: 0, onnx: 1 };
const backendLabels: Record<string, string> = { all: 'All', onnx: 'ONNX (SPAN x2)' };
const categoryLabels: Record<string, string> = { restore: 'Restore', upscale: 'Upscale', denoise: 'Denoise', deblur: 'Deblur', helper: 'Helper', resize: 'Resize', custom: 'Custom' };
const categoryOrder: Record<string, number> = { restore: 0, upscale: 1, denoise: 2, deblur: 3, helper: 4, resize: 5, custom: 6 };

function getDimensionLabel(descriptor: EffectDescriptor): string {
  if (descriptor.dimensionBehavior.kind === 'scale') return \`x\${descriptor.dimensionBehavior.scale ?? 1}\`;
  return descriptor.dimensionBehavior.kind === 'target' ? 'target' : 'same';
}

export function getEffectGroupLabel(descriptor: EffectDescriptor, activeBackend: string = 'all'): string {
  if (activeBackend === 'all') return backendLabels[descriptor.backendId] ?? descriptor.backendId;
  return categoryLabels[descriptor.category] ?? descriptor.category;
}

export function createEffectPresentationItem(descriptor: EffectDescriptor, activeBackend: string = 'all'): EffectPresentationItem {
  const backendLabel = backendLabels[descriptor.backendId] ?? descriptor.backendId;
  const groupLabel = getEffectGroupLabel(descriptor, activeBackend);
  const dimensionLabel = getDimensionLabel(descriptor);
  return { descriptor, backendLabel, groupLabel, dimensionLabel, searchText: [descriptor.name, descriptor.id, descriptor.key, descriptor.backendId, descriptor.category, groupLabel, dimensionLabel].join(' ').toLowerCase(), sortKey: \`\${descriptor.backendId}:\${descriptor.category}:\${descriptor.name}\` };
}

export function getEffectPresentationGroups(descriptors: readonly EffectDescriptor[], activeBackend: string = 'all', query: string = ''): EffectPresentationGroup[] {
  const items = descriptors
    .map(d => createEffectPresentationItem(d, activeBackend))
    .filter(item => !query || item.searchText.includes(query.toLowerCase()))
    .sort((a, b) => { const wa = backendOrder[a.descriptor.backendId] ?? 99; const wb = backendOrder[b.descriptor.backendId] ?? 99; if (wa !== wb) return wa - wb; const ga = categoryOrder[a.descriptor.category] ?? 99; const gb = categoryOrder[b.descriptor.category] ?? 99; if (ga !== gb) return ga - gb; return a.descriptor.name.localeCompare(b.descriptor.name); });
  const groups: EffectPresentationGroup[] = [];
  let current = '';
  let currentItems: EffectPresentationItem[] = [];
  for (const item of items) { if (item.groupLabel !== current) { if (currentItems.length) groups.push({ label: current, items: currentItems }); current = item.groupLabel; currentItems = [item]; } else currentItems.push(item); }
  if (currentItems.length) groups.push({ label: current, items: currentItems });
  return groups;
}

// Backward-compatible 2-form API kept for the old call sites + tests:
//   summarizeEffectChain(descriptors, labelCallback) -> compact string
//   summarizeEffectChain(descriptors, activeBackend) -> string[]
export function summarizeEffectChain(descriptors: readonly EffectDescriptor[], arg2: string | ((e: EffectDescriptor) => string)): string | string[] {
  if (typeof arg2 === 'string') return descriptors.map(d => getEffectGroupLabel(d, arg2));
  const labels = descriptors.map(arg2);
  const limit = 4;
  if (labels.length <= limit) return labels.join(' > ');
  return labels.slice(0, limit).join(' > ') + ' +' + (labels.length - limit);
}
`;
  fs.writeFileSync(p, content);
  console.log('effect-presentation.ts rewritten (canonical, backward-compatible summarizeEffectChain)');
})();

// test/unit/effect-presentation.test.ts: restore exact original test content (it pasted before my mangling).
(() => {
  const p = 'test/unit/effect-presentation.test.ts';
  const content = `import { describe, expect, it } from 'vitest';
import { listEffectDescriptors } from '../../src/core/effects/registry';
import { createEffectPresentationItem, getEffectGroupLabel, getEffectPresentationGroups, summarizeEffectChain } from '../../src/ui/options/modules/effect-presentation';

const visibleEffects = listEffectDescriptors(false);

describe('options effect presentation', () => {
  it('groups visible effects by backend for the all tab', () => {
    const groups = getEffectPresentationGroups(visibleEffects, 'all', '');
    expect(groups.map(group => group.label)).toEqual(['ONNX (SPAN x2)']);
  });

  it('does not include helper or internal resize effects in the browser source list', () => {
    expect(visibleEffects.map(effect => effect.id)).not.toContain('anime4k/Helper/ClampHighlights');
    expect(visibleEffects.map(effect => effect.id)).not.toContain('core/Resize/ToTarget');
    expect(visibleEffects.map(effect => effect.id)).not.toContain('core/internal/ResizeLinear');
  });

  it('searches by backend, model family, key, and name terms', () => {
    const onnx = getEffectPresentationGroups(visibleEffects, 'all', 'span').flatMap(group => group.items.map(item => item.descriptor.id));
    expect(onnx).toContain('onnx/Upscale/SPANx2');
  });

  it('summarizes effect chains with a compact overflow count', () => {
    const descriptors: any[] = [
      { id: 'a', backendId: 'onnx', key: 'a', name: 'a' },
      { id: 'b', backendId: 'onnx', key: 'b', name: 'b' },
      { id: 'c', backendId: 'onnx', key: 'c', name: 'c' },
      { id: 'd', backendId: 'onnx', key: 'd', name: 'd' },
      { id: 'e', backendId: 'onnx', key: 'e', name: 'e' },
      { id: 'f', backendId: 'onnx', key: 'f', name: 'f' },
    ];
    const summary = summarizeEffectChain(descriptors as any, (effect: any) => effect.key.toUpperCase());
    expect(summary).toBe('A > B > C > D +2');
  });
});
`;
  fs.writeFileSync(p, content);
  console.log('test/unit/effect-presentation.test.ts restored to canonical form');
})();

console.log('DONE canonical rewrite');