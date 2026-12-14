import { Box, Text } from 'ink';
import React from 'react';
import { statusColor, type Theme } from './theme';

export interface ListItem {
  id: string;
  label: string;
  right?: string;
  meta?: string;
  status?: 'ok' | 'warn' | 'err' | 'unknown';
}

export function Panel(props: {
  title?: string;
  theme: Theme;
  width?: number | string;
  height?: number;
  focused?: boolean;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <Box
      flexDirection="column"
      borderStyle="round"
      borderColor={props.focused ? props.theme.accent : props.theme.border}
      paddingX={1}
      {...(props.width !== undefined ? { width: props.width } : {})}
      {...(props.height !== undefined ? { height: props.height } : {})}
      overflow="hidden"
    >
      {props.title ? (
        <Text bold color={props.focused ? props.theme.accent : props.theme.text} wrap="truncate">
          {props.title}
        </Text>
      ) : null}
      {props.children}
    </Box>
  );
}

export function Badge(props: { label: string; status?: 'ok' | 'warn' | 'err' | 'unknown'; theme: Theme }): React.ReactElement {
  return (
    <Text color={statusColor(props.theme, props.status)}>
      {props.status === 'ok' ? '● ' : props.status === 'warn' ? '● ' : props.status === 'err' ? '● ' : '○ '}
      {props.label}
    </Text>
  );
}

export function EmptyState(props: { title: string; hint?: string; theme: Theme }): React.ReactElement {
  return (
    <Box flexDirection="column" paddingY={1}>
      <Text color={props.theme.warning}>{props.title}</Text>
      {props.hint ? <Text color={props.theme.dim}>{props.hint}</Text> : null}
    </Box>
  );
}

export function List(props: {
  items: ListItem[];
  index: number;
  height: number;
  theme: Theme;
}): React.ReactElement {
  const { items, index, height, theme } = props;
  const windowSize = Math.max(1, height);
  const start = Math.max(0, Math.min(index - Math.floor(windowSize / 2), Math.max(0, items.length - windowSize)));
  const visible = items.slice(start, start + windowSize);

  return (
    <Box flexDirection="column">
      {visible.map((item, offset) => {
        const selected = start + offset === index;
        return (
          <Box key={`${item.id}-${start + offset}`} flexDirection="row" justifyContent="space-between">
            <Text inverse={selected} color={selected ? theme.selected : theme.text} wrap="truncate">
              {selected ? '› ' : '  '}
              {item.label}
            </Text>
            {item.right ? (
              <Text inverse={selected} wrap="truncate" color={selected ? theme.selected : statusColor(theme, item.status)}>
                {' '}
                {item.right}
              </Text>
            ) : null}
          </Box>
        );
      })}
      {start > 0 ? <Text color={theme.dim}>↑ {start} more</Text> : null}
      {start + windowSize < items.length ? (
        <Text color={theme.dim}>↓ {items.length - start - windowSize} more</Text>
      ) : null}
    </Box>
  );
}

export function KeyHints(props: { hints: Array<[string, string]>; theme: Theme }): React.ReactElement {
  return (
    <Text wrap="truncate">
      {props.hints.map(([key, label], index) => (
        <Text key={`${key}-${index}`} color={props.theme.dim}>
          {index > 0 ? '  ·  ' : ''}
          <Text color={props.theme.accent} bold>
            {key}
          </Text>{' '}
          {label}
        </Text>
      ))}
    </Text>
  );
}

export function SectionTitle(props: { children: React.ReactNode; theme: Theme }): React.ReactElement {
  return (
    <Text bold color={props.theme.accent}>
      {props.children}
    </Text>
  );
}

export function Field(props: { label: string; value?: React.ReactNode; theme: Theme; dim?: boolean }): React.ReactElement {
  return (
    <Box flexDirection="row">
      <Box width={18}>
        <Text color={props.theme.dim} wrap="truncate">
          {props.label}
        </Text>
      </Box>
      <Box flexGrow={1}>
        <Text color={props.dim ? props.theme.dim : props.theme.text} wrap="truncate">
          {props.value ?? '—'}
        </Text>
      </Box>
    </Box>
  );
}

export function HealthDot(props: { health: 'healthy' | 'warning' | 'error' | 'unknown'; theme: Theme }): React.ReactElement {
  const status = props.health === 'healthy' ? 'ok' : props.health === 'warning' ? 'warn' : props.health === 'error' ? 'err' : 'unknown';
  return (
    <Text color={statusColor(props.theme, status)}>
      ● {props.health}
    </Text>
  );
}

export function Spinner(props: { label: string; theme: Theme }): React.ReactElement {
  return <Text color={props.theme.accent}>◐ {props.label}</Text>;
}
