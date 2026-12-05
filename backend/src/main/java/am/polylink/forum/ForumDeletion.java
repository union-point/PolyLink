package am.polylink.forum;

import org.springframework.jdbc.core.JdbcTemplate;

/** Content removal inside the caller's transaction, after account locks. */
public final class ForumDeletion {
    private ForumDeletion() {}

    public static void forAccount(JdbcTemplate db, int user) {
        var parents =
                db.queryForList(
                        "SELECT TopicId FROM dbo.ForumTopics WHERE UserId=? UNION SELECT TopicId FROM dbo.ForumReplies WHERE UserId=? ORDER BY TopicId",
                        Integer.class,
                        user,
                        user);
        for (int topic : parents)
            db.queryForList(
                    "SELECT TopicId FROM dbo.ForumTopics WITH(UPDLOCK,HOLDLOCK) WHERE TopicId=?",
                    topic);

        db.update("DELETE forum.CreateRequests WHERE UserId=?", user);
        db.update(
                "DELETE q FROM forum.CreateRequests q JOIN dbo.ForumReplies r ON q.Operation='reply' AND q.ResourceId=r.ReplyId JOIN dbo.ForumTopics t ON t.TopicId=r.TopicId WHERE t.UserId=?",
                user);
        for (int topic :
                db.queryForList(
                        "SELECT TopicId FROM dbo.ForumTopics WHERE UserId=? ORDER BY TopicId",
                        Integer.class,
                        user)) topic(db, topic);

        for (int reply :
                db.queryForList(
                        "SELECT ReplyId FROM dbo.ForumReplies WHERE UserId=? ORDER BY TopicId,ReplyId",
                        Integer.class,
                        user)) reply(db, reply);
        db.update("DELETE dbo.ForumReplyLikes WHERE UserId=?", user);
    }

    static void topic(JdbcTemplate db, int topic) {
        db.update(
                "DELETE auth.ActivityNotifications WHERE Kind='FORUM_REPLY' AND TopicId=?", topic);
        db.update(
                "DELETE l FROM dbo.ForumReplyLikes l JOIN dbo.ForumReplies r ON r.ReplyId=l.ReplyId WHERE r.TopicId=?",
                topic);
        db.update("DELETE dbo.ForumReplies WHERE TopicId=?", topic);
        db.update("DELETE dbo.ForumTopics WHERE TopicId=?", topic);
    }

    static void reply(JdbcTemplate db, int reply) {
        db.update(
                "DELETE auth.ActivityNotifications WHERE Kind='FORUM_REPLY' AND ReplyId=?", reply);
        db.update("DELETE dbo.ForumReplyLikes WHERE ReplyId=?", reply);
        db.update("DELETE dbo.ForumReplies WHERE ReplyId=?", reply);
    }
}
