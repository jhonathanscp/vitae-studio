import type { CVData, CuratedJobResume, StyleConfig } from "../resume/resume.types";

export interface UserResume {
    id: string;
    userId: string;
    title: string;
    isDefault: boolean;
    data: CVData;
    theme: StyleConfig;
    savedJobs: CuratedJobResume[];
    createdAt: Date;
    updatedAt: Date;
}

export interface NewUserResume {
    userId: string;
    title: string;
    isDefault: boolean;
    data: CVData;
    theme: StyleConfig;
    savedJobs: CuratedJobResume[];
}

export type UserResumePatch = Partial<
    Pick<UserResume, "title" | "isDefault" | "data" | "theme" | "savedJobs">
>;

/** Currículo vazio inicial criado no registro (template neutro, sem dados de exemplo). */
export const EMPTY_RESUME_DATA: CVData = {
    personal: {
        fullName: "",
        title: "",
        email: "",
        phone: "",
        location: "",
        linkedin: "",
        github: ""
    },
    objective: "",
    experience: [],
    education: [],
    projects: [],
    certificates: [],
    skills: [],
    languages: [],
    style: {
        theme: "modern",
        fontFamily: "inter",
        accentColor: "#7c3aed",
        spacing: "normal"
    }
};
