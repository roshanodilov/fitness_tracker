import { useQuery } from '@tanstack/react-query';
import { Send } from 'lucide-react-native';
import { type ReactNode, useEffect, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { markRead, messagesQuery, type Pair, sendMessage, unreadQuery } from '@/data/chat';
import { useAction } from '@/data/queries';
import { when } from '@/lib/format';
import { useMe } from '@/lib/session';
import { Button, Chips, Empty, ErrorNote, IconButton, Loaded, Text } from './kit';
import { color, font, MAX_WIDTH, NAV_SPACE } from './theme';

const PAGE = 50;
const QUICK = {
  athlete: ['Всё сделал!', 'Можно перенести тренировку?', 'Спасибо!'],
  coach: ['Отличная работа!', 'Как самочувствие?', 'Не забудьте про воду и сон'],
};

/** Переписка пары. focused: экран открыт, значит входящие прочитаны. */
export function ChatView({ pair, header, nav, focused }: { pair: Pair; header: ReactNode; nav?: boolean; focused: boolean }) {
  const me = useMe();
  const inset = useSafeAreaInsets();
  const [limit, setLimit] = useState(PAGE);
  const [text, setText] = useState('');
  const { coachId, athleteId } = pair;
  const query = useQuery({ ...messagesQuery(pair, limit), placeholderData: (old) => old });
  const unread = useQuery(unreadQuery(me.id)).data?.[me.id === coachId ? athleteId : coachId] ?? 0;
  const send = useAction(sendMessage);
  const { mutate: read } = useAction((p: Pair) => markRead(p, me.id));

  useEffect(() => {
    if (focused && unread) read({ coachId, athleteId });
  }, [focused, unread, coachId, athleteId, read]);

  const submit = (body: string) => {
    if (!body.trim() || send.isPending) return;
    // Поле очищаем после отправки: при ошибке набранное не пропадёт.
    send.mutate({ ...pair, body: body.trim() }, { onSuccess: () => setText((t) => (t === body ? '' : t)) });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[s.column, { flex: 1, paddingTop: inset.top + 16 }]}>
        <View style={{ paddingHorizontal: 18, paddingBottom: 8 }}>{header}</View>
        {query.data ? (
          <FlatList
            inverted={query.data.length > 0}
            data={query.data}
            keyExtractor={(m) => m.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: 18, paddingVertical: 8, gap: 8 }}
            ListEmptyComponent={<Empty>Сообщений пока нет. Напишите первым</Empty>}
            ListFooterComponent={query.data.length >= limit ? <Button small kind="soft" title="Показать раньше" onPress={() => setLimit(limit + PAGE)} /> : undefined}
            renderItem={({ item: m }) => {
              const mine = m.sender_id === me.id;
              return (
                <View style={[s.bubble, mine ? s.mine : s.theirs]}>
                  <Text tint={mine ? '#ffffff' : color.ink}>{m.body}</Text>
                  <Text v="note" style={{ fontSize: 11, lineHeight: 14 }} tint={mine ? '#b5b9ad' : color.mute}>{when(m.created_at)}</Text>
                </View>
              );
            }}
          />
        ) : <View style={{ flex: 1, paddingHorizontal: 18 }}><Loaded query={query}>{() => null}</Loaded></View>}
        <View style={{ paddingHorizontal: 18, gap: 8, paddingTop: 8, paddingBottom: inset.bottom + (nav ? NAV_SPACE - 10 : 12) }}>
          <ErrorNote error={send.error} />
          {text ? null : <Chips scroll tint={color.limeSoft} options={QUICK[me.id === coachId ? 'coach' : 'athlete'].map((x) => [x, x] as const)} selected={[]} onToggle={submit} />}
          <View style={s.inputRow}>
            <TextInput accessibilityLabel="Сообщение" placeholder="Сообщение" placeholderTextColor={color.mute} value={text} onChangeText={setText}
              multiline maxLength={4000} style={s.input} />
            <IconButton icon={Send} tint={color.lime} label="Отправить сообщение" disabled={!text.trim() || send.isPending} onPress={() => submit(text)} />
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  column: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  bubble: { maxWidth: '82%', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10, gap: 2 },
  mine: { alignSelf: 'flex-end', backgroundColor: color.ink, borderBottomRightRadius: 6 },
  theirs: { alignSelf: 'flex-start', backgroundColor: color.card, borderBottomLeftRadius: 6 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: { flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, backgroundColor: color.card, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontFamily: font.regular, fontSize: 16, color: color.ink },
});
