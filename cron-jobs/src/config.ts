export interface CronJob {
  cron: string;
  workflows: string[];
}

export const CRON_JOBS: CronJob[] = [
  {
    cron: '0 13,14 * * *',
    workflows: ['clear-menus.yml']
  },
  {
    cron: '30 19,20 * * *',
    workflows: ['clear-menus.yml']
  }
];
