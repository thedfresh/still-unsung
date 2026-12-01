-- Item 139: a recording has no source description; its type and its link carry that.
ALTER TABLE "recordings" DROP COLUMN "description";
