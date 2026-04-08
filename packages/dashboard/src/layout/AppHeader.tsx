import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { LogOut, ChevronDown, Plug, Languages } from 'lucide-react';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@insforge/ui';
import { Avatar, AvatarFallback, Separator, ThemeSelect } from '../components';
import { cn } from '../lib/utils/utils';
import { useTheme } from '../lib/contexts/ThemeContext';
import { useAuth } from '../lib/contexts/AuthContext';
import { useModal } from '../lib/hooks/useModal';

// Import SVG icons
import DiscordIcon from '../assets/logos/discord.svg?react';
import GitHubIcon from '../assets/logos/github.svg?react';
import InsForgeLogoLight from '../assets/logos/insforge_light.svg';
import InsForgeLogoDark from '../assets/logos/insforge_dark.svg';
import LogoXT from '../assets/logos/logo_xt_chinhan.png';

export default function AppHeader() {
  const { t, i18n } = useTranslation();
  const { resolvedTheme } = useTheme();
  const { user, logout } = useAuth();
  const { setConnectDialogOpen } = useModal();
  const [githubStars, setGithubStars] = useState<number | null>(null);

  const toggleLanguage = () => {
    const nextLang = i18n.language === 'en' ? 'vi' : 'en';
    void i18n.changeLanguage(nextLang);
  };

  // Fetch GitHub stars
  useEffect(() => {
    fetch('https://api.github.com/repos/InsForge/InsForge')
      .then((res) => res.json())
      .then((data) => {
        if (data.stargazers_count !== undefined) {
          setGithubStars(data.stargazers_count);
        }
      })
      .catch((err) => {
        console.error('Failed to fetch GitHub stars:', err);
      });
  }, []);

  const formatStars = (count: number): string => {
    if (count >= 1000) {
      return `${(count / 1000).toFixed(1)}k`;
    }
    return count.toString();
  };

  const getUserInitials = (email: string) => {
    if (!email) {
      return 'U';
    }
    const parts = email.split('@')[0].split('.');
    if (parts.length > 1) {
      return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
    }
    return email.substring(0, 2).toUpperCase();
  };

  const getAvatarColor = (email: string) => {
    if (!email) {
      return 'bg-gray-500';
    }
    const hash = email.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const colors = [
      'bg-blue-500',
      'bg-green-500',
      'bg-yellow-500',
      'bg-purple-500',
      'bg-pink-500',
      'bg-indigo-500',
    ];
    return colors[hash % colors.length];
  };

  return (
    <>
      <div className="h-12 w-full bg-semantic-2 border-b border-[var(--alpha-8)] z-50 flex items-center justify-between px-6">
        {/* Project Title / Logo */}
        <div className="flex items-center gap-2">
          <img src={LogoXT} alt="xT chinhan logo" className="h-6 w-auto" />
          <span className="text-lg font-bold text-foreground">xT chinhan</span>
        </div>

        <div className="flex items-center gap-1">
          <ThemeSelect />
          <Separator className="h-5 mx-2" orientation="vertical" />

          {/* Language Toggle */}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={toggleLanguage}
            className="gap-2 rounded-[14px] px-2 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
          >
            <Languages className="h-4 w-4" />
            <span className="text-xs font-medium uppercase">{i18n.language}</span>
          </Button>

          <Separator className="h-5 mx-2" orientation="vertical" />
          {/* MCP Connection Status */}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setConnectDialogOpen(true)}
            className="gap-1 rounded-[14px] border-[var(--alpha-8)] px-2 [&_svg]:size-4"
          >
            <Plug aria-hidden="true" />
            <span>{t('common.connect')}</span>
          </Button>

          {/* User Profile*/}
          <Separator className="h-5 mx-2" orientation="vertical" />
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <button className="w-50 flex items-center gap-3 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-[8px] pr-3 transition-all duration-200 group">
                <Avatar className="h-8 w-8 ring-2 ring-white dark:ring-gray-700 shadow-sm">
                  <AvatarFallback
                    className={cn(
                      'text-white font-medium text-sm',
                      getAvatarColor(user?.email ?? '')
                    )}
                  >
                    {getUserInitials(user?.email ?? '')}
                  </AvatarFallback>
                </Avatar>
                <div className="text-left hidden md:block">
                  <p className="text-sm font-medium text-zinc-950 dark:text-zinc-100 leading-tight">
                    {t('common.admin')}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {user?.email || t('common.administrator')}
                  </p>
                </div>
                <ChevronDown className="h-5 w-5 text-black dark:text-white hidden md:block ml-auto" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48" sideOffset={8} collisionPadding={16}>
              <DropdownMenuItem
                onClick={() => void logout()}
                className="cursor-pointer text-red-600 dark:text-red-400"
              >
                <LogOut className="mr-2 h-4 w-4" />
                <span>{t('common.sign_out')}</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </>
  );
}
