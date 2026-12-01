UPDATE "Settings"
SET "publicInfo" = json_remove("publicInfo", '$.shopUrl')
WHERE json_type("publicInfo", '$.shopUrl') IS NOT NULL;
