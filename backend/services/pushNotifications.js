const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

function notificationBody(message) {
  if (message.text) return message.text.slice(0, 140);
  if (message.media?.kind === 'image') return '📷 Photo';
  if (message.media?.filename) return `📎 ${message.media.filename}`.slice(0, 140);
  return 'Sent an attachment';
}

async function notifyOfflineConversationMembers({
  UserModel,
  conversation,
  message,
  senderId,
  isUserOnline = () => false,
  fetchImpl = globalThis.fetch,
}) {
  try {
    const recipientIds = [...new Set((conversation.participants || [])
      .map((participant) => String(participant._id || participant))
      .filter((participantId) => participantId !== String(senderId) && !isUserOnline(participantId)))];
    if (!recipientIds.length || typeof fetchImpl !== 'function') return;

    const [recipients, sender] = await Promise.all([
      UserModel.find({ _id: { $in: recipientIds } }).select('_id pushTokens'),
      UserModel.findById(senderId).select('name avatarUrl'),
    ]);
    const title = conversation.type === 'group' ? conversation.title : sender?.name || 'New message';
    const payloads = recipients.flatMap((recipient) => (recipient.pushTokens || []).map((pushToken) => ({
      to: pushToken,
      title,
      body: notificationBody(message),
      sound: 'default',
      channelId: 'messages',
      data: {
        conversationId: String(conversation._id),
        title,
        isGroup: conversation.type === 'group',
        userId: conversation.type === 'group' ? undefined : String(senderId),
        avatarUrl: conversation.type === 'group' ? undefined : sender?.avatarUrl || '',
      },
    })));

    for (let index = 0; index < payloads.length; index += 100) {
      await fetchImpl(EXPO_PUSH_URL, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(payloads.slice(index, index + 100)),
        signal: AbortSignal.timeout(7000),
      });
    }
  } catch {
    // Push delivery is best effort; it must not fail an already-persisted chat message.
  }
}

module.exports = { EXPO_PUSH_URL, notificationBody, notifyOfflineConversationMembers };
