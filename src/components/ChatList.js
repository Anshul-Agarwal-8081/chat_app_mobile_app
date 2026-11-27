import { FlatList } from 'react-native';
import ChatItem from './ChatItem';

export default function ChatList({ data, onChatPress, contentContainerStyle }) {
  return (
    <FlatList
      data={data}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => <ChatItem chat={item} onPress={() => onChatPress(item)} />}
      contentContainerStyle={contentContainerStyle}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    />
  );
}
