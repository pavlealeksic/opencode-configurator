import { Box, Text, useInput } from 'ink';
import React, { useEffect, useState } from 'react';
import { EmptyState, KeyHints, List, Panel, type ListItem } from './components';
import type { Theme } from './theme';

export interface BrowserAction<T> {
  key: string;
  label: string;
  run: (item: T | undefined) => void | Promise<void>;
}

export interface BrowserProps<T> {
  title: string;
  items: T[];
  itemId: (item: T) => string;
  itemLabel: (item: T) => string;
  itemRight?: (item: T) => string;
  itemStatus?: (item: T) => 'ok' | 'warn' | 'err' | 'unknown' | undefined;
  renderDetail: (item: T) => React.ReactNode;
  actions?: Array<BrowserAction<T>>;
  emptyTitle: string;
  emptyHint?: string;
  active: boolean;
  theme: Theme;
  width: number;
  height: number;
  detailTitle?: (item: T) => string;
}

export function Browser<T>(props: BrowserProps<T>): React.ReactElement {
  const { items, active, theme, height, width } = props;
  const [index, setIndex] = useState(0);
  const safeIndex = items.length === 0 ? 0 : Math.min(index, items.length - 1);
  const item = items[safeIndex];

  useEffect(() => {
    if (index > items.length - 1) setIndex(Math.max(0, items.length - 1));
  }, [items.length, index]);

  useInput(
    (input, key) => {
      if (key.upArrow || input === 'k') {
        setIndex((current) => Math.max(0, current - 1));
        return;
      }
      if (key.downArrow || input === 'j') {
        setIndex((current) => Math.min(items.length - 1, current + 1));
        return;
      }
      if (key.pageDown) {
        setIndex((current) => Math.min(items.length - 1, current + Math.max(1, height - 6)));
        return;
      }
      if (key.pageUp) {
        setIndex((current) => Math.max(0, current - Math.max(1, height - 6)));
        return;
      }
      for (const action of props.actions ?? []) {
        if (input === action.key) {
          void action.run(item);
          return;
        }
      }
    },
    { isActive: active },
  );

  const listWidth = Math.max(28, Math.min(Math.floor(width * 0.45), 52));
  const listItems: ListItem[] = items.map((entry, position) => ({
    id: props.itemId(entry),
    label: props.itemLabel(entry),
    ...(props.itemRight ? { right: props.itemRight(entry) } : {}),
    ...(props.itemStatus ? { status: props.itemStatus(entry) } : {}),
  }));
  const hints: Array<[string, string]> = [
    ['↑/↓', 'move'],
    ...(props.actions ?? []).map((action) => [action.key, action.label] as [string, string]),
  ];

  return (
    <Box flexDirection="row" height={height}>
      <Box width={listWidth} marginRight={1} flexDirection="column">
        <Panel title={`${props.title} (${items.length})`} theme={theme} focused={active} height={height}>
          <Box flexDirection="column" height={height - 4}>
            {items.length === 0 ? (
              <EmptyState title={props.emptyTitle} hint={props.emptyHint} theme={theme} />
            ) : (
              <List items={listItems} index={safeIndex} height={height - 4} theme={theme} />
            )}
          </Box>
          <KeyHints theme={theme} hints={hints} />
        </Panel>
      </Box>
      <Box flexGrow={1} flexDirection="column">
        <Panel
          title={item && props.detailTitle ? props.detailTitle(item) : item ? props.itemLabel(item) : 'Details'}
          theme={theme}
          height={height}
          focused={false}
        >
          <Box flexDirection="column">
            {item ? (
              props.renderDetail(item)
            ) : (
              <Text color={theme.dim}>Select an item to see details.</Text>
            )}
          </Box>
        </Panel>
      </Box>
    </Box>
  );
}
