import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
export const activities = sqliteTable('activities', {
 id: text('id').primaryKey(), userId: text('user_id').notNull(), kind: text('kind').notNull(),
 score: integer('score').notNull().default(0), duration: integer('duration').notNull(),
 detail: text('detail').notNull(), createdAt: integer('created_at').notNull(),
}, t => [index('activities_user_created').on(t.userId, t.createdAt), index('activities_kind_score').on(t.kind,t.score)]);
