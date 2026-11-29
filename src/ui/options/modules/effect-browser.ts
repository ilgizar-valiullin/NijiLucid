import type { EffectDescriptor } from '../../../types';
import {
  EffectBrowserBackendId,
  getEffectPresentationGroups,
} from './effect-presentation';

export interface EffectBrowserState {
  modeId: string | null;
  backendId: EffectBrowserBackendId;
  query: string;
}

export interface RenderEffectBrowserOptions {
  modeId: string;
  effects: readonly EffectDescriptor[];
  state: EffectBrowserState;
  onToggle(): void;
  onBackendChange(backendId: EffectBrowserBackendId): void;
  onQueryChange(query: string): void;
  onAddEffect(effect: EffectDescriptor): void | Promise<void>;
}

const backendTabs: Array<{ id: EffectBrowserBackendId; labelKey: string; fallback: string }> = [
  { id: 'all', labelKey: 'effectBrowserAll', fallback: 'All' },
  { id: 'onnx', labelKey: '', fallback: 'ONNX' },
];

function getMessage(key: string, fallback: string): string {
  if (!key) {
    return fallback;
  }

  return chrome.i18n.getMessage(key) || fallback;
}

function getAddEffectLabel(): string {
  return `+ ${getMessage('addEffect', 'Add effect').replace(/(?:\.\.\.|…)$/, '')}`;
}

function createElement<K extends keyof HTMLElementTagNameMap>(
  tagName: K,
  className?: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tagName);
  if (className) {
    element.className = className;
  }
  return element;
}

function createDomId(modeId: string, suffix: string): string {
  return `effect-browser-${modeId}-${suffix}`;
}

function renderBackendTabs(
  activeBackendId: EffectBrowserBackendId,
  onBackendChange: (backendId: EffectBrowserBackendId) => void,
): HTMLElement {
  const tabList = createElement('div', 'effect-browser-tabs');
  for (const tab of backendTabs) {
    const tabButton = createElement('button', 'effect-browser-tab');
    tabButton.type = 'button';
    tabButton.textContent = getMessage(tab.labelKey, tab.fallback);
    tabButton.setAttribute('aria-pressed', String(tab.id === activeBackendId));
    tabButton.onclick = () => onBackendChange(tab.id);
    tabList.appendChild(tabButton);
  }
  return tabList;
}

export function renderEffectBrowser(options: RenderEffectBrowserOptions): HTMLElement {
  const container = createElement('div', 'effect-browser');
  container.appendChild(renderBackendTabs(options.state.backendId, options.onBackendChange));
  return container;
}