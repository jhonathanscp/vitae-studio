import { z } from "zod";

const personalSchema = z.object({
    fullName: z.string(),
    title: z.string(),
    email: z.string(),
    phone: z.string(),
    location: z.string(),
    linkedin: z.string(),
    github: z.string()
});

const experienceItemSchema = z.object({
    id: z.string(),
    company: z.string(),
    role: z.string(),
    location: z.string(),
    startDate: z.string(),
    endDate: z.string(),
    description: z.string()
});

const educationItemSchema = z.object({
    id: z.string(),
    institution: z.string(),
    degree: z.string(),
    startDate: z.string(),
    endDate: z.string(),
    description: z.string()
});

const projectItemSchema = z.object({
    id: z.string(),
    name: z.string(),
    role: z.string(),
    link: z.string(),
    startDate: z.string(),
    endDate: z.string(),
    description: z.string()
});

const certificateItemSchema = z.object({
    id: z.string(),
    name: z.string(),
    organization: z.string(),
    date: z.string()
});

const languageItemSchema = z.object({
    id: z.string(),
    name: z.string(),
    level: z.string()
});

export const styleConfigSchema = z.object({
    theme: z.string(),
    fontFamily: z.string(),
    accentColor: z.string(),
    spacing: z.string()
});

export const cvSchema = z.object({
    personal: personalSchema,
    objective: z.string(),
    experience: z.array(experienceItemSchema),
    education: z.array(educationItemSchema),
    projects: z.array(projectItemSchema),
    certificates: z.array(certificateItemSchema),
    skills: z.array(z.string()),
    languages: z.array(languageItemSchema),
    style: styleConfigSchema
});

export const enrichedCVSchema = cvSchema.omit({ style: true });

export const itemCurationSchema = z.object({
    included: z.boolean(),
    relevanceScore: z.number().optional(),
    tailoredDescription: z.string().optional()
});

export const curationResultSchema = z.object({
    jobTitle: z.string(),
    company: z.string().optional(),
    matchScore: z.number(),
    matchedKeywords: z.array(z.string()),
    missingKeywords: z.array(z.string()),
    tailoredTitle: z.string().optional(),
    tailoredObjective: z.string(),
    experience: z.record(z.string(), itemCurationSchema),
    projects: z.record(z.string(), itemCurationSchema),
    education: z.record(z.string(), itemCurationSchema),
    certificates: z.record(z.string(), itemCurationSchema),
    selectedSkills: z.array(z.string())
});
