package am.polylink.posts;

import org.springframework.jdbc.core.JdbcTemplate;

/** Content removal inside the caller's transaction, after account locks. */
public final class PostDeletion {
    private PostDeletion() {}

    public static void forAccount(JdbcTemplate db, int user) {
        var parents =
                db.queryForList(
                        "SELECT PostId FROM dbo.Posts WHERE UserId=? UNION SELECT PostId FROM dbo.PostComments WHERE UserId=? ORDER BY PostId",
                        Integer.class,
                        user,
                        user);
        for (int post : parents)
            db.queryForList(
                    "SELECT PostId FROM dbo.Posts WITH(UPDLOCK,HOLDLOCK) WHERE PostId=?", post);

        for (int post :
                db.queryForList(
                        "SELECT PostId FROM dbo.Posts WHERE UserId=? ORDER BY PostId",
                        Integer.class,
                        user)) post(db, post);

        for (var row :
                db.queryForList(
                        "SELECT PostId,CommentId FROM dbo.PostComments WHERE UserId=? ORDER BY PostId,CommentId",
                        user)) comment(db, (int) row.get("PostId"), (int) row.get("CommentId"));
    }

    static void post(JdbcTemplate db, int post) {
        db.update("DELETE auth.ActivityNotifications WHERE Kind='POST_COMMENT' AND PostId=?", post);
        db.update("DELETE dbo.PostComments WHERE PostId=?", post);
        db.update("DELETE dbo.Posts WHERE PostId=?", post);
    }

    static void comment(JdbcTemplate db, int post, int comment) {
        db.update(
                "DELETE auth.ActivityNotifications WHERE Kind='POST_COMMENT' AND PostId=? AND CommentId=?",
                post,
                comment);
        db.update("DELETE dbo.PostComments WHERE PostId=? AND CommentId=?", post, comment);
    }
}
