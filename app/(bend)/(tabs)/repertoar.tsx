import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { Pressable, Text, View } from 'react-native';
import { useActivity } from '../../../src/activity';
import { ImportBadge, useImportStatus } from '../../../src/import-status';
import type { Repertoire } from '../../../../../packages/domain/repertoire';
import { Action, ActionGrid, colors, Heading, Icon, LoadingLine, Row, Screen, SelectionMotion } from '../../../src/ui';

function RepertoireRow({ list, count }: { list: Repertoire; count: number }) {
  const status = useImportStatus(list.id);
  const visible = status && (status.remaining || !status.seen);
  const progress = visible ? ` · ${status.remaining ? 'Dopuna' : 'Završeno'} ${status.percent}%` : '';
  return <Row title={list.name} icon="files" compact highlighted={list.isMain}
    iconOverlay={visible ? <ImportBadge complete={!status.remaining} /> : undefined}
    subtitle={`${count} pjesama${list.isMain ? ' · Glavni' : ''}${progress}`}
    onPress={() => router.push({ pathname: '/repertoar/lista', params: { repertoar: list.id } })} />;
}

export default function RepertoireCatalog() {
  const { repertoires, songs, loading, busy, error, mode, setMainRepertoire } = useActivity();
  const [pending, setPending] = useState<string>();
  const lists = [...repertoires].sort((a, b) => Number(b.isMain) - Number(a.isMain) || a.name.localeCompare(b.name, 'sr-Latn'));
  return <Screen>
    <Heading title="Repertoari" subtitle="Organizuj pjesme po sastavu, nastupu ili vrsti muzike." />
    <ActionGrid>
      {mode === 'supabase' && <Action title="Uvezi repertoar pomoću AI" icon="plus" onPress={() => router.push('/repertoar/uvoz')} />}
      <Action title="Napravi repertoar ručno" secondary={mode === 'supabase'} icon="plus" onPress={() => router.push('/repertoar/novi')} />
    </ActionGrid>
    {error && <Text accessibilityRole="alert" className="font-sans text-base text-dim">{error}</Text>}
    {loading && lists.length === 0 ? <LoadingLine label="Učitavamo repertoare…" />
      : lists.length === 0 && <Text className="font-sans text-base text-dim">Još nema repertoara.</Text>}
    <View className="gap-1.5">
      {lists.map((list) => <View key={list.id} className="flex-row items-center gap-2">
        <View className="min-w-0 flex-1">
          <RepertoireRow list={list} count={songs.filter(song => song.repertoireId === list.id).length} />
        </View>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: list.isMain, disabled: busy || list.isMain }}
          accessibilityLabel={list.isMain ? `${list.name} je glavni repertoar` : `Postavi ${list.name} kao glavni repertoar`}
          disabled={busy || !!pending || list.isMain} onPress={async () => {
            if (pending) return;
            setPending(list.id);
            try { await setMainRepertoire(list.id); } finally { setPending(undefined); }
          }}
          className={`min-h-11 min-w-11 items-center justify-center rounded-[14px] border active:opacity-75 ${list.isMain ? 'border-[#604057] bg-[#281A2A]' : 'border-line bg-panel'}`}>
          <SelectionMotion selected={list.isMain}>
            {pending === list.id && !list.isMain ? <ActivityIndicator color={colors.violet} size="small" />
              : <Icon name="star" size={21} color={list.isMain ? colors.violet : colors.dim} weight={list.isMain ? 'fill' : 'regular'} />}
          </SelectionMotion>
        </Pressable>
      </View>)}
    </View>
  </Screen>;
}
