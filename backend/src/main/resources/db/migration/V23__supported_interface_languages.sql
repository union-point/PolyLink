-- Keep language reference rows and all user content; only retire Russian preferences.
IF NOT EXISTS(SELECT 1 FROM dbo.Languages WHERE Code=N'hy')
 INSERT dbo.Languages(Code,Name) VALUES (N'hy',N'Armenian');
IF NOT EXISTS(SELECT 1 FROM dbo.Languages WHERE Code=N'en')
 INSERT dbo.Languages(Code,Name) VALUES (N'en',N'English');
UPDATE u SET LanguageId=(SELECT Id FROM dbo.Languages WHERE Code=N'hy')
FROM dbo.Users u JOIN dbo.Languages l ON l.Id=u.LanguageId WHERE l.Code=N'ru';
