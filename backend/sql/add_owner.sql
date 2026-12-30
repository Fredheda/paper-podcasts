-- One-time (PP-72): give every paper in an existing `papers` table to one
-- owner. Run in the Portal Query Editor, signed in as the Entra ID admin,
-- before deploying the version with owners. The version before it keeps
-- working, because the column has a default.
--
-- First copy the files into the owner's folder (the originals stay):
--   az storage blob copy start-batch --account-name fhstorageportfolio \
--     --source-container paper-podcasts --destination-container paper-podcasts \
--     --destination-path <Entra object ID>
DECLARE @owner NVARCHAR(64) = N'<Entra object ID>';
DECLARE @primary_key SYSNAME = (
    SELECT name FROM sys.key_constraints
    WHERE parent_object_id = OBJECT_ID('papers') AND type = 'PK'
);
DECLARE @sql NVARCHAR(MAX) = N'
    ALTER TABLE papers ADD owner NVARCHAR(64) NOT NULL DEFAULT ''' + @owner + N''';
    ALTER TABLE papers DROP CONSTRAINT ' + QUOTENAME(@primary_key) + N';
    ALTER TABLE papers ADD PRIMARY KEY (owner, arxiv_id);';
SET XACT_ABORT ON;
BEGIN TRANSACTION;
EXEC sp_executesql @sql;
COMMIT;
