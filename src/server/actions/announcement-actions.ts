"use server";

import { z } from "zod";
import {
    announcementIdSchema,
    createAnnouncementSchema,
    listAnnouncementsSchema,
    updateAnnouncementSchema,
} from "@/features/announcements/schemas";
import { secureAction } from "@/server/actions/secure";
import {
    createAnnouncement,
    getAnnouncementUnreadCount,
    listAnnouncements,
    openAnnouncement,
    updateAnnouncement,
} from "@/server/services/announcements";

export const listAnnouncementsAction = secureAction({
    permission: ["announcement:view", "announcement:manage"],
    schema: listAnnouncementsSchema,
    handler: ({ actor, input }) => listAnnouncements({ actor, filter: input }),
});

export const getAnnouncementUnreadCountAction = secureAction({
    permission: "announcement:view",
    schema: z.object({}),
    handler: ({ actor }) => getAnnouncementUnreadCount({ actor }),
});

export const openAnnouncementAction = secureAction({
    permission: ["announcement:view", "announcement:manage"],
    schema: announcementIdSchema,
    handler: ({ actor, input }) => openAnnouncement({ actor, announcementId: input.announcementId }),
});

export const createAnnouncementAction = secureAction({
    permission: "announcement:manage",
    schema: createAnnouncementSchema,
    handler: ({ actor, input }) => createAnnouncement({ actor, input }),
});

export const updateAnnouncementAction = secureAction({
    permission: "announcement:manage",
    schema: updateAnnouncementSchema,
    handler: ({ actor, input }) => updateAnnouncement({ actor, input }),
});
