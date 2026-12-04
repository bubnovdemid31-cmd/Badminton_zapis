ALTER TABLE "Trainer" ADD COLUMN "displayName" TEXT NOT NULL DEFAULT '';
UPDATE "Trainer" SET "displayName" = 'Дарья', "photoUrl" = '/trainers/darya.webp' WHERE id = 'club-darya-t';
UPDATE "Trainer" SET "displayName" = 'Полина', "photoUrl" = '/trainers/polina-t.webp' WHERE id = 'club-polina-t';
UPDATE "Trainer" SET "displayName" = 'Георгий' WHERE id = 'club-georgy-b';
UPDATE "Trainer" SET "displayName" = 'Полина' WHERE id = 'club-polina-d';

ALTER TABLE "Settings" ADD COLUMN "contactName" TEXT NOT NULL DEFAULT 'Полина';
UPDATE "Settings" SET "phone" = '+7 966 285 46 08' WHERE id = 'club';
UPDATE "Settings"
SET "publicInfo" = json_set("publicInfo", '$.week', json(
  replace(replace(replace(replace(
    json_extract("publicInfo", '$.week'),
    '"Полина Тимофеева"', '"Полина"'),
    '"Дарья Трушникова"', '"Дарья"'),
    '"Георгий Батаенков"', '"Георгий"'),
    '"Полина Дерюгина"', '"Полина"')
))
WHERE json_type("publicInfo", '$.week') = 'array';
