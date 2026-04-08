import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Cpu, HardDrive, Plug, RefreshCw, Settings } from 'lucide-react';
import {
  Button,
  CopyButton,
  ConfirmDialog,
  Input,
  MenuDialog,
  MenuDialogContent,
  MenuDialogDescription,
  MenuDialogSideNav,
  MenuDialogSideNavHeader,
  MenuDialogSideNavTitle,
  MenuDialogNav,
  MenuDialogNavList,
  MenuDialogNavItem,
  MenuDialogMain,
  MenuDialogHeader,
  MenuDialogTitle,
  MenuDialogBody,
  MenuDialogFooter,
  MenuDialogCloseButton,
} from '@insforge/ui';
import type { InstanceInfoEvent } from '@insforge/shared-schemas';
import { useApiKey } from '../../../lib/hooks/useMetadata';
import { useDashboardHost, useIsCloudHostingMode } from '../../../lib/config/DashboardHostContext';
import { useHealth } from '../../../lib/hooks/useHealth';
import {
  CLOUD_PROJECT_INFO_QUERY_KEY,
  useCloudProjectInfo,
  type CloudProjectInfo,
} from '../../../lib/hooks/useCloudProjectInfo';
import { useConfirm } from '../../../lib/hooks/useConfirm';
import { useToast } from '../../../lib/hooks/useToast';
import { useModal } from '../../../lib/contexts/ModalContext';
import {
  cn,
  compareVersions,
  getBackendUrl,
  isInsForgeCloudProject,
} from '../../../lib/utils/utils';
import { MCPSection, CLISection, ConnectionStringSection } from './connect';
import { metadataService } from '../../../lib/services/metadata.service';

type TabType = 'info' | 'compute' | 'connect';

const INFO_FIELD_CLASS =
  'flex h-8 w-full items-center rounded border border-[var(--alpha-12)] bg-[var(--alpha-4)] px-2.5 text-sm leading-5 text-foreground';

export default function ProjectSettingsMenuDialog() {
  const { t } = useTranslation();
  const host = useDashboardHost();
  const isCloudHostingMode = useIsCloudHostingMode();
  const { isSettingsDialogOpen, settingsDefaultTab, closeSettingsDialog } = useModal();
  const [activeTab, setActiveTab] = useState<TabType>('info');
  const [isVersionOutdated, setIsVersionOutdated] = useState(false);
  const [isUpdatingVersion, setIsUpdatingVersion] = useState(false);
  const [projectName, setProjectName] = useState('');
  const [projectNameInitialValue, setProjectNameInitialValue] = useState('');
  const [isProjectNameFocused, setIsProjectNameFocused] = useState(false);
  const [instanceInfo, setInstanceInfo] = useState<Omit<InstanceInfoEvent, 'type'> | null>(null);
  const [selectedInstanceType, setSelectedInstanceType] = useState<string | null>(null);
  const [isChangingInstanceType, setIsChangingInstanceType] = useState(false);
  const [isRotatingApiKey, setIsRotatingApiKey] = useState(false);

  const { apiKey, isLoading: isApiKeyLoading } = useApiKey();
  const { version, isLoading: isVersionLoading } = useHealth();
  const { projectInfo, isLoading: isProjectInfoLoading } = useCloudProjectInfo();
  const { confirm, confirmDialogProps } = useConfirm();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const isCloud = isInsForgeCloudProject();
  const canUseCloudHost = isCloud && isCloudHostingMode;
  const projectUrl = useMemo(() => `${getBackendUrl().replace(/\/$/, '')}/`, []);

  const maskedApiKey = apiKey ? `ik_${'*'.repeat(22)}` : 'ik_**********************';
  const latestVersion = projectInfo.latestVersion ?? null;

  const sectionTitle =
    activeTab === 'connect'
      ? t('settings.connect')
      : activeTab === 'compute'
        ? t('settings.compute')
        : t('settings.project_info');
  const isProjectNameDirty = projectName !== projectNameInitialValue;
  const showProjectNameActions =
    isCloud && activeTab === 'info' && (isProjectNameFocused || isProjectNameDirty);
  const showComputeActions =
    activeTab === 'compute' &&
    !!instanceInfo &&
    !!selectedInstanceType &&
    selectedInstanceType !== instanceInfo.currentInstanceType;

  const projectedComputeCost = useMemo(() => {
    if (!instanceInfo || !selectedInstanceType) {
      return null;
    }

    const currentInstance = instanceInfo.instanceTypes.find(
      (type) => type.id === instanceInfo.currentInstanceType
    );
    const nextInstance = instanceInfo.instanceTypes.find(
      (type) => type.id === selectedInstanceType
    );

    if (!currentInstance || !nextInstance) {
      return null;
    }

    const rawProjectedCost =
      instanceInfo.currentOrgComputeCost -
      currentInstance.pricePerMonth +
      nextInstance.pricePerMonth;

    const credits = instanceInfo.computeCredits === -1 ? Infinity : instanceInfo.computeCredits;
    const creditDeduction =
      credits === Infinity ? rawProjectedCost : Math.min(Math.max(rawProjectedCost, 0), credits);
    const afterCredits = Math.max(0, rawProjectedCost - creditDeduction);

    return {
      afterCredits,
    };
  }, [instanceInfo, selectedInstanceType]);

  const requestInstanceInfo = useCallback(async () => {
    if (host.mode === 'cloud-hosting' && host.onRequestInstanceInfo) {
      try {
        const nextInstanceInfo = await host.onRequestInstanceInfo();
        setInstanceInfo(nextInstanceInfo);
        setSelectedInstanceType(null);
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : t('database.failed_to_load_tables'),
          'error'
        );
      }
      return;
    }
  }, [host, showToast]);

  useEffect(() => {
    if (isSettingsDialogOpen) {
      const cloudProjectName = projectInfo.name ?? '';
      const nextTab: TabType =
        settingsDefaultTab === 'connect'
          ? 'connect'
          : settingsDefaultTab === 'compute' && canUseCloudHost
            ? 'compute'
            : 'info';

      setActiveTab(nextTab);
      setProjectName(cloudProjectName);
      setProjectNameInitialValue(cloudProjectName);
      setIsProjectNameFocused(false);

      if (canUseCloudHost) {
        void requestInstanceInfo();
      }
      return;
    }

    setIsUpdatingVersion(false);
    setIsChangingInstanceType(false);
    setIsProjectNameFocused(false);
    setSelectedInstanceType(null);
  }, [
    canUseCloudHost,
    isSettingsDialogOpen,
    projectInfo.name,
    requestInstanceInfo,
    settingsDefaultTab,
  ]);

  useEffect(() => {
    if (version && latestVersion) {
      const comparison = compareVersions(version, latestVersion);
      setIsVersionOutdated(comparison < 0);
    }
  }, [version, latestVersion]);

  useEffect(() => {
    if (!isSettingsDialogOpen || !canUseCloudHost || isProjectInfoLoading) {
      return;
    }

    if (isProjectNameDirty || isProjectNameFocused) {
      return;
    }

    const cloudProjectName = projectInfo.name ?? '';
    setProjectName(cloudProjectName);
    setProjectNameInitialValue(cloudProjectName);
  }, [
    isSettingsDialogOpen,
    canUseCloudHost,
    isProjectInfoLoading,
    isProjectNameDirty,
    isProjectNameFocused,
    projectInfo.name,
  ]);

  const handleDeleteProject = async () => {
    const confirmed = await confirm({
      title: t('settings.delete_project'),
      description: t('settings.delete_confirm'),
      confirmText: t('settings.delete_project'),
      cancelText: t('common.cancel'),
      destructive: true,
    });

    if (!confirmed) {
      return;
    }

    if (host.mode === 'cloud-hosting' && host.onDeleteProject) {
      try {
        await host.onDeleteProject();
      } catch (error) {
        showToast(error instanceof Error ? error.message : t('settings.delete_project'), 'error');
      }
      return;
    }
  };

  const handleUpdateVersion = async () => {
    if (host.mode === 'cloud-hosting' && host.onUpdateVersion) {
      setIsUpdatingVersion(true);
      try {
        await host.onUpdateVersion();
      } catch (error) {
        setIsUpdatingVersion(false);
        showToast(
          error instanceof Error ? error.message : t('settings.upgrading'),
          'error'
        );
      }
      return;
    }
  };

  const handleCancelProjectNameEdit = () => {
    setProjectName(projectNameInitialValue);
    setIsProjectNameFocused(false);
  };

  const handleSaveProjectName = async () => {
    const nextProjectName = projectName.trim();

    if (!isProjectNameDirty || !nextProjectName) {
      return;
    }

    if (host.mode === 'cloud-hosting' && host.onRenameProject) {
      try {
        await host.onRenameProject(nextProjectName);
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : t('common.error'),
          'error'
        );
        return;
      }
    } else {
      return;
    }

    queryClient.setQueryData<CloudProjectInfo>(CLOUD_PROJECT_INFO_QUERY_KEY, (previous = {}) => ({
      ...previous,
      name: nextProjectName,
    }));

    setProjectName(nextProjectName);
    setProjectNameInitialValue(nextProjectName);
    setIsProjectNameFocused(false);
  };

  const handleRotateApiKey = async () => {
    const confirmed = await confirm({
      title: t('settings.rotate_key'),
      description: t('settings.rotate_key_desc'),
      confirmText: t('settings.rotate'),
      cancelText: t('common.cancel'),
      destructive: true,
    });

    if (!confirmed) {
      return;
    }

    setIsRotatingApiKey(true);
    try {
      const result = await metadataService.rotateApiKey(24);
      queryClient.setQueryData(['metadata', 'apiKey'], result.apiKey);
      showToast(
        t('settings.rotate_success'),
        'success'
      );
    } catch {
      showToast(t('common.error'), 'error');
    } finally {
      setIsRotatingApiKey(false);
    }
  };

  const handleChangeInstanceType = async () => {
    if (
      !instanceInfo ||
      !selectedInstanceType ||
      selectedInstanceType === instanceInfo.currentInstanceType
    ) {
      return;
    }

    setIsChangingInstanceType(true);
    showToast(
      t('settings.applying'),
      'success'
    );

    if (host.mode === 'cloud-hosting' && host.onRequestInstanceTypeChange) {
      try {
        const result = await host.onRequestInstanceTypeChange(selectedInstanceType);
        setIsChangingInstanceType(false);

        if (result.success) {
          const nextInstanceType = result.instanceType ?? selectedInstanceType;
          if (result.instanceType) {
            setInstanceInfo((prev) =>
              prev
                ? {
                    ...prev,
                    currentInstanceType: nextInstanceType,
                  }
                : prev
            );
          }
          setSelectedInstanceType(null);
          void requestInstanceInfo();
          return;
        }

        showToast(result.error || t('common.error'), 'error');
      } catch (error) {
        setIsChangingInstanceType(false);
        showToast(
          error instanceof Error ? error.message : t('common.error'),
          'error'
        );
      }
      return;
    }
  };

  return (
    <>
      <ConfirmDialog {...confirmDialogProps} />
      <MenuDialog
        open={isSettingsDialogOpen}
        onOpenChange={(open) => {
          if (!open) {
            closeSettingsDialog();
          }
        }}
      >
        <MenuDialogContent>
          <MenuDialogSideNav>
            <MenuDialogSideNavHeader>
            <MenuDialogSideNavTitle>{t('settings.title')}</MenuDialogSideNavTitle>
            </MenuDialogSideNavHeader>
            <MenuDialogNav className="gap-0 pb-2">
              <MenuDialogNavList className="gap-1">
                <MenuDialogNavItem
                  icon={<Settings className="size-5" />}
                  active={activeTab === 'info'}
                  onClick={() => setActiveTab('info')}
                >
                  {t('settings.general')}
                </MenuDialogNavItem>
                <MenuDialogNavItem
                  icon={<Plug className="size-5" />}
                  active={activeTab === 'connect'}
                  onClick={() => setActiveTab('connect')}
                >
                  {t('settings.connect')}
                </MenuDialogNavItem>
                {canUseCloudHost && (
                  <MenuDialogNavItem
                    icon={<HardDrive className="size-5" />}
                    active={activeTab === 'compute'}
                    onClick={() => {
                      setActiveTab('compute');
                      void requestInstanceInfo();
                    }}
                  >
                    {t('settings.compute')}
                  </MenuDialogNavItem>
                )}
              </MenuDialogNavList>
            </MenuDialogNav>
          </MenuDialogSideNav>

          <MenuDialogMain>
            <MenuDialogHeader>
              <MenuDialogTitle>{sectionTitle}</MenuDialogTitle>
              <MenuDialogDescription className="sr-only">
                {t('settings.title')}
              </MenuDialogDescription>
              <MenuDialogCloseButton className="ml-auto self-start" />
            </MenuDialogHeader>

            <MenuDialogBody
              className={cn('border-b-0 p-4', activeTab === 'info' ? 'gap-0' : 'gap-8')}
            >
              {activeTab === 'info' && (
                <div className="flex w-full flex-col">
                  {isCloud && (
                    <>
                      <div className="flex items-start gap-6">
                        <div className="w-[200px] shrink-0">
                          <p className="py-1.5 text-sm leading-5 text-foreground">{t('settings.project_name')}</p>
                        </div>
                        <div className="flex min-w-0 flex-1 items-start gap-1.5">
                          <Input
                            value={
                              canUseCloudHost && isProjectInfoLoading ? t('common.loading') : projectName
                            }
                            onChange={(event) => setProjectName(event.target.value)}
                            onFocus={() => setIsProjectNameFocused(true)}
                            onBlur={() => setIsProjectNameFocused(false)}
                            disabled={canUseCloudHost && isProjectInfoLoading}
                            className={cn(
                              'h-8',
                              canUseCloudHost && isProjectInfoLoading && 'animate-pulse cursor-wait'
                            )}
                          />
                        </div>
                      </div>

                      <div className="flex h-5 items-center">
                        <div className="h-px w-full bg-[var(--alpha-8)]" />
                      </div>
                    </>
                  )}

                  <div className="flex items-start gap-6">
                    <div className="w-[200px] shrink-0">
                      <p className="py-1.5 text-sm leading-5 text-foreground">{t('settings.project_url')}</p>
                    </div>
                    <div className="flex min-w-0 flex-1 items-start gap-1.5">
                      <div className={INFO_FIELD_CLASS}>
                        <span className="min-w-0 flex-1 truncate">{projectUrl}</span>
                        <CopyButton
                          text={projectUrl}
                          showText={false}
                          className="ml-2 shrink-0 text-muted-foreground hover:text-foreground"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex h-5 items-center">
                    <div className="h-px w-full bg-[var(--alpha-8)]" />
                  </div>

                  <div className="flex items-start gap-6">
                    <div className="w-[200px] shrink-0">
                      <p className="py-1.5 text-sm leading-5 text-foreground">{t('settings.api_key')}</p>
                      <p className="pb-2 text-[13px] leading-[18px] text-muted-foreground">
                        {t('settings.api_key_desc')}
                      </p>
                    </div>
                    <div className="flex min-w-0 flex-1 items-start gap-1.5">
                      <div className={cn(INFO_FIELD_CLASS, isApiKeyLoading && 'animate-pulse')}>
                        <span className="min-w-0 flex-1 truncate">
                          {isApiKeyLoading ? t('common.loading') : maskedApiKey}
                        </span>
                        {!isApiKeyLoading && apiKey && (
                          <CopyButton
                            text={apiKey}
                            showText={false}
                            className="ml-2 shrink-0 text-muted-foreground hover:text-foreground"
                          />
                        )}
                      </div>
                      <Button
                        variant="secondary"
                        onClick={() => void handleRotateApiKey()}
                        disabled={isApiKeyLoading || isRotatingApiKey}
                        className="h-8 shrink-0 rounded border-[var(--alpha-8)] bg-card px-3 text-sm font-medium"
                      >
                        <RefreshCw
                          className={cn('mr-1.5 size-3.5', isRotatingApiKey && 'animate-spin')}
                        />
                        {isRotatingApiKey ? t('settings.rotating') : t('settings.rotate')}
                      </Button>
                    </div>
                  </div>

                  <div className="flex h-5 items-center">
                    <div className="h-px w-full bg-[var(--alpha-8)]" />
                  </div>

                  <div className="flex items-start gap-6">
                    <div className="w-[200px] shrink-0">
                      <p className="py-1.5 text-sm leading-5 text-foreground">{t('settings.version')}</p>
                    </div>
                    <div className="flex min-w-0 flex-1 items-start gap-1.5">
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <div className={cn(INFO_FIELD_CLASS, isVersionLoading && 'animate-pulse')}>
                          <span className="truncate">
                            {isVersionLoading ? t('common.loading') : version || t('common.unknown')}
                          </span>
                        </div>
                        {latestVersion && isVersionOutdated && (
                          <p className="text-[13px] leading-[18px] text-muted-foreground">
                            {latestVersion} is available for upgrade
                          </p>
                        )}
                      </div>
                      {canUseCloudHost && isVersionOutdated && (
                        <Button
                          onClick={() => void handleUpdateVersion()}
                          disabled={isUpdatingVersion}
                          className="h-8 rounded px-3 text-sm font-medium"
                        >
                          {isUpdatingVersion ? t('settings.upgrading') : t('settings.upgrade')}
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="flex h-5 items-center">
                    <div className="h-px w-full bg-[var(--alpha-8)]" />
                  </div>

                  {canUseCloudHost && (
                    <div className="flex items-start gap-6">
                      <div className="w-[200px] shrink-0">
                        <p className="py-1.5 text-sm leading-5 text-foreground">{t('settings.delete_project')}</p>
                      </div>
                      <div className="flex min-w-0 flex-1 items-start justify-end gap-1.5">
                        <Button
                          variant="destructive"
                          onClick={() => void handleDeleteProject()}
                          className="h-8 rounded px-3 text-sm font-medium"
                        >
                          {t('settings.delete_project')}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'connect' && (
                <div className="flex w-full flex-col">
                  {canUseCloudHost && (
                    <>
                      <div className="flex items-start gap-6">
                        <div className="w-[200px] shrink-0">
                          <p className="py-1.5 text-sm leading-5 text-foreground">{t('settings.cli')}</p>
                          <p className="pb-2 text-[13px] leading-[18px] text-muted-foreground">
                            {t('settings.cli_desc')}
                          </p>
                        </div>
                        <div className="flex min-w-0 flex-1 items-start gap-1.5">
                          <CLISection className="w-full gap-4" />
                        </div>
                      </div>

                      <div className="flex h-5 items-center">
                        <div className="h-px w-full bg-[var(--alpha-8)]" />
                      </div>
                    </>
                  )}

                  <div className="flex items-start gap-6">
                    <div className="w-[200px] shrink-0">
                      <p className="py-1.5 text-sm leading-5 text-foreground">{t('settings.mcp')}</p>
                      <p className="pb-2 text-[13px] leading-[18px] text-muted-foreground">
                        {t('settings.mcp_desc')}
                      </p>
                    </div>
                    <div className="flex min-w-0 flex-1 items-start gap-1.5">
                      <MCPSection
                        apiKey={apiKey || ''}
                        appUrl={projectUrl}
                        isLoading={isApiKeyLoading}
                        className="w-full gap-3"
                      />
                    </div>
                  </div>

                  {isCloud && (
                    <>
                      <div className="flex h-5 items-center">
                        <div className="h-px w-full bg-[var(--alpha-8)]" />
                      </div>

                      <div className="flex items-start gap-6">
                        <div className="w-[200px] shrink-0">
                          <p className="py-1.5 text-sm leading-5 text-foreground">
                            {t('settings.connection_string')}
                          </p>
                          <p className="pb-2 text-[13px] leading-[18px] text-muted-foreground">
                            {t('settings.conn_string_desc')}
                          </p>
                        </div>
                        <div className="flex min-w-0 flex-1 items-start gap-1.5">
                          <ConnectionStringSection className="w-full" />
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}

              {activeTab === 'compute' && canUseCloudHost && (
                <div className="flex w-full flex-col gap-4">
                  {!instanceInfo ? (
                    <div className={cn(INFO_FIELD_CLASS, 'justify-between')}>
                      <span className="text-muted-foreground">{t('common.loading')}</span>
                    </div>
                  ) : (
                    <>
                      {instanceInfo.planName === 'free' && (
                        <div className="flex flex-col gap-2 rounded border border-[var(--alpha-12)] bg-[var(--alpha-4)] p-3">
                          <p className="text-sm leading-5 text-foreground">
                            {t('settings.compute_upgrade_desc')}
                          </p>
                          <div className="flex justify-end">
                            <Button
                              type="button"
                              className="h-8 rounded px-3 text-sm font-medium"
                              onClick={() => host.onNavigateToSubscription?.()}
                            >
                              Upgrade Plan
                            </Button>
                          </div>
                        </div>
                      )}

                      <div className="grid gap-3 md:grid-cols-2">
                        {instanceInfo.instanceTypes.map((instanceType) => {
                          const isCurrent = instanceType.id === instanceInfo.currentInstanceType;
                          const isSelected = instanceType.id === selectedInstanceType;
                          const isFreePlan = instanceInfo.planName === 'free';
                          const isDisabled = isChangingInstanceType || (isFreePlan && !isCurrent);

                          return (
                            <button
                              key={instanceType.id}
                              type="button"
                              disabled={isDisabled}
                              onClick={() => {
                                if (!isCurrent) {
                                  setSelectedInstanceType(instanceType.id);
                                }
                              }}
                              className={cn(
                                'flex flex-col gap-3 rounded border p-3 text-left transition-colors',
                                isDisabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
                                isCurrent
                                  ? 'border-foreground bg-[var(--alpha-4)]'
                                  : isSelected
                                    ? 'border-primary bg-[var(--alpha-4)]'
                                    : 'border-[var(--alpha-12)] hover:border-[var(--alpha-16)]'
                              )}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-medium text-foreground">
                                  {instanceType.id}
                                </span>
                                {isCurrent ? (
                                  <span className="text-xs text-muted-foreground">{t('settings.current')}</span>
                                ) : (
                                  <span className="text-xs text-muted-foreground">
                                    ${instanceType.pricePerHour.toFixed(4)} / {t('common.hour')}
                                  </span>
                                )}
                              </div>
                              <div className="space-y-1">
                                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                  <HardDrive className="size-3.5 shrink-0" />
                                  <span>{instanceType.ram}</span>
                                </div>
                                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                  <Cpu className="size-3.5 shrink-0" />
                                  <span>{instanceType.cpu}</span>
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              )}
            </MenuDialogBody>
            {showProjectNameActions && (
              <MenuDialogFooter className="border-t border-[var(--alpha-8)]">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleCancelProjectNameEdit}
                  className="h-8 rounded border-[var(--alpha-8)] bg-card px-3 text-sm font-medium"
                >
                  {t('common.cancel')}
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    void handleSaveProjectName();
                  }}
                  disabled={!isProjectNameDirty}
                  className="h-8 rounded px-3 text-sm font-medium"
                >
                  {t('common.save')}
                </Button>
              </MenuDialogFooter>
            )}
            {showComputeActions && (
              <MenuDialogFooter className="border-t border-[var(--alpha-8)]">
                <div className="mr-auto text-sm text-muted-foreground">
                  {projectedComputeCost && (
                    <span>
                      {t('settings.projected_cost')}{' '}
                      <span className="text-foreground">
                        ${projectedComputeCost.afterCredits.toFixed(2)}
                      </span>
                    </span>
                  )}
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setSelectedInstanceType(null)}
                  className="h-8 rounded border-[var(--alpha-8)] bg-card px-3 text-sm font-medium"
                  disabled={isChangingInstanceType}
                >
                  {t('common.cancel')}
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    void handleChangeInstanceType();
                  }}
                  disabled={isChangingInstanceType}
                  className="h-8 rounded px-3 text-sm font-medium"
                >
                  {isChangingInstanceType ? t('settings.applying') : t('settings.apply_changes')}
                </Button>
              </MenuDialogFooter>
            )}
          </MenuDialogMain>
        </MenuDialogContent>
      </MenuDialog>
    </>
  );
}
