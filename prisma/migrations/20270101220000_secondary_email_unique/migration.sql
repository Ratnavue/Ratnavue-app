-- A second address signs in too, so it can belong to one account only.
CREATE UNIQUE INDEX "User_secondaryEmail_key" ON "User"("secondaryEmail");
