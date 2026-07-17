-- CreateTable
CREATE TABLE "Item" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "imagePath" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "subcategory" TEXT NOT NULL DEFAULT '',
    "colors" TEXT NOT NULL DEFAULT '[]',
    "pattern" TEXT NOT NULL DEFAULT 'solid',
    "fabricGuess" TEXT NOT NULL DEFAULT '',
    "formalityScore" INTEGER NOT NULL DEFAULT 0,
    "seasons" TEXT NOT NULL DEFAULT '[]',
    "notes" TEXT NOT NULL DEFAULT '',
    "needsReview" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Outfit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "occasion" TEXT NOT NULL,
    "targetFormality" INTEGER NOT NULL,
    "itemIds" TEXT NOT NULL DEFAULT '[]',
    "rationale" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
