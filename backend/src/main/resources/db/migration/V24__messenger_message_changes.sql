ALTER TABLE messaging.Rooms ADD MessageRevision bigint NOT NULL
    CONSTRAINT DF_RoomMessageRevision DEFAULT 0;
ALTER TABLE messaging.Messages ADD Revision bigint NOT NULL
    CONSTRAINT DF_MessageRevision DEFAULT 0,
    Removed bit NOT NULL CONSTRAINT DF_MessageRemoved DEFAULT 0;
GO
ALTER TABLE messaging.Messages ADD CONSTRAINT CK_MessageRemoved CHECK (Removed=0 OR DeletedAt IS NOT NULL);
CREATE UNIQUE INDEX UX_MessageRevision ON messaging.Messages(RoomId, Revision) WHERE Revision>0;
