// Only a block owned by the caller can be removed from this flow.
export async function openDirectWithUnblock(chat, userId, confirm) {
  try { return await chat.directContact(userId); }
  catch (error) {
    if (error.code !== 'DIRECT_BLOCKED_BY_YOU') throw error;
    if (!await confirm({ messageKey: "chat.confirmUnblock" })) return null;
    await chat.block(userId, false);
    return chat.directContact(userId);
  }
}


export async function contactUrl(chat, userId, confirm) {
  const contact = await openDirectWithUnblock(chat, userId, confirm);
  if (!contact) return null;
  return contact.visible
    ? `message.html?room=${encodeURIComponent(contact.roomId)}`
    : `message.html?contact=${encodeURIComponent(userId)}`;
}
