import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "careerradar_guest_skills_v1";
const DEFAULT_GUEST_SKILLS = ["TypeScript", "React", "Python", "SQL", "Git"];

export function useGuestSkills() {
  const [guestSkills, setGuestSkillsState] = useState<string[]>(() => {
    if (typeof window === "undefined") return DEFAULT_GUEST_SKILLS;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return DEFAULT_GUEST_SKILLS;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((item): item is string => typeof item === "string");
      }
      return DEFAULT_GUEST_SKILLS;
    } catch {
      return DEFAULT_GUEST_SKILLS;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(guestSkills));
    } catch {
      // ignore quota/private mode errors
    }
  }, [guestSkills]);

  const setGuestSkills = useCallback((skills: string[]) => {
    setGuestSkillsState(skills);
  }, []);

  const toggleGuestSkill = useCallback((skill: string) => {
    setGuestSkillsState(prev => {
      const exists = prev.some(s => s.toLowerCase() === skill.toLowerCase());
      if (exists) {
        return prev.filter(s => s.toLowerCase() !== skill.toLowerCase());
      }
      return [...prev, skill];
    });
  }, []);

  return { guestSkills, setGuestSkills, toggleGuestSkill };
}
