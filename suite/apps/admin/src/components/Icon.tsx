import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Database,
  Trophy,
  Check,
  Clock3,
  Copy,
  Eye,
  ExternalLink,
  FileStack,
  Flag,
  History,
  House,
  Link2,
  LogOut,
  Menu,
  Palette,
  Plus,
  RefreshCw,
  Save,
  Settings,
  ShieldAlert,
  Trash2,
  Upload,
  Users,
  UserRound,
  X,
  type LucideIcon,
  type LucideProps,
} from 'lucide-react';

export type IconName =
  | 'overview'
  | 'marker'
  | 'template'
  | 'calendar'
  | 'link'
  | 'theme'
  | 'settings'
  | 'roles'
  | 'history'
  | 'check'
  | 'save'
  | 'publish'
  | 'close'
  | 'plus'
  | 'up'
  | 'down'
  | 'copy'
  | 'trash'
  | 'preview'
  | 'menu'
  | 'logout'
  | 'warning'
  | 'refresh'
  | 'clock'
  | 'external'
  | 'left'
  | 'right'
  | 'data'
  | 'trophy';
export type AccountIconName = IconName | 'user';

const icons: Record<AccountIconName, LucideIcon> = {
  user: UserRound,
  left: ChevronLeft,
  right: ChevronRight,
  data: Database,
  trophy: Trophy,
  overview: House,
  marker: Flag,
  template: FileStack,
  calendar: CalendarDays,
  link: Link2,
  theme: Palette,
  settings: Settings,
  roles: Users,
  history: History,
  check: Check,
  save: Save,
  publish: Upload,
  close: X,
  plus: Plus,
  up: ArrowUp,
  down: ArrowDown,
  copy: Copy,
  trash: Trash2,
  preview: Eye,
  menu: Menu,
  logout: LogOut,
  warning: ShieldAlert,
  refresh: RefreshCw,
  clock: Clock3,
  external: ExternalLink,
};

export function Icon({ name, ...props }: LucideProps & { name: AccountIconName }) {
  const Component = icons[name];
  return <Component aria-hidden="true" focusable="false" {...props} />;
}
