export function deleteAccountContent(state, userIds) {
  if (userIds.size === 0) return;
  const posts = new Set(state.posts.filter(item => userIds.has(item.userId)).map(item => item.id));
  const topics = new Set(state.topics.filter(item => userIds.has(item.userId)).map(item => item.id));
  const comments = new Set(state.comments
    .filter(item => userIds.has(item.userId) || posts.has(item.postId)).map(item => item.id));
  const replies = new Set(state.replies
    .filter(item => userIds.has(item.userId) || topics.has(item.topicId)).map(item => item.id));

  state.posts = state.posts.filter(item => !posts.has(item.id));
  state.topics = state.topics.filter(item => !topics.has(item.id));
  state.comments = state.comments.filter(item => !comments.has(item.id));
  state.replies = state.replies.filter(item => !replies.has(item.id));
  for (const reply of state.replies) {
    reply.likes = reply.likes.filter(id => !userIds.has(id));
  }
  state.activity = state.activity.filter(item => {
    if (item.kind === 'POST_COMMENT') return !posts.has(item.postId) && !comments.has(item.commentId);
    if (item.kind === 'FORUM_REPLY') return !topics.has(item.topicId) && !replies.has(item.replyId);
    return true;
  });
  state.forumRequests = state.forumRequests.filter(item =>
    !userIds.has(item.user) && !(item.op === 'reply' && replies.has(item.id)));
}
