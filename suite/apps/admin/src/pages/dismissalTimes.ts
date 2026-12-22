import { timeToMinutes, type AdminScheduleTemplate } from '../domain/model';

export type TemplateDismissalTime = {
  id: string;
  key: 'A' | 'B' | 'C';
  label: string;
  time: string;
};

export const getTemplateDismissalTimes = (
  templates: readonly Pick<AdminScheduleTemplate, 'id' | 'name' | 'isActive' | 'blocks'>[],
): TemplateDismissalTime[] =>
  templates
    .flatMap((template) => {
      const key = template.name
        .trim()
        .match(/^([ABC])(?:\b|$)/i)?.[1]
        ?.toUpperCase() as 'A' | 'B' | 'C' | undefined;
      if (!key || !template.isActive || !template.blocks.length) return [];
      const minutes = template.blocks.reduce<number | null>((latest, block) => {
        const end = timeToMinutes(block.endTime);
        return end === null ? latest : Math.max(latest ?? end, end);
      }, null);
      if (minutes === null) return [];
      const hours24 = Math.floor(minutes / 60);
      const hours12 = hours24 % 12 || 12;
      const minute = String(minutes % 60).padStart(2, '0');
      return [
        {
          id: template.id,
          key,
          label: template.name,
          time: `${hours12}:${minute} ${hours24 < 12 ? 'AM' : 'PM'}`,
        },
      ];
    })
    .sort(
      (left, right) => left.key.localeCompare(right.key) || left.label.localeCompare(right.label),
    );
