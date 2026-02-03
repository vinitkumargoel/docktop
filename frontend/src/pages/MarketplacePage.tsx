import { useState, useMemo } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  Search,
  Package,
  Database,
  Code2,
  Activity,
  Film,
  Briefcase,
  Server,
  Rocket,
  AlertCircle,
  CheckCircle2,
  Loader2,
  ExternalLink,
} from 'lucide-react';

import { PageHeader } from '@/components/layout';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Badge,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Skeleton,
  ScrollArea,
  Progress,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/components/ui';
import { apiHelpers } from '@/services/api';
import { cn } from '@/lib/utils';
import type {
  MarketplaceApp,
  MarketplaceCategory,
  MarketplaceAppEnvVar,
  DeployMarketplaceAppRequest,
  ApiResponse,
} from '@/types';

// Category configuration
const CATEGORIES: {
  id: MarketplaceCategory | 'all';
  label: string;
  icon: React.ReactNode;
}[] = [
  { id: 'all', label: 'All', icon: <Package className="h-4 w-4" /> },
  { id: 'databases', label: 'Databases', icon: <Database className="h-4 w-4" /> },
  { id: 'development', label: 'Development', icon: <Code2 className="h-4 w-4" /> },
  { id: 'monitoring', label: 'Monitoring', icon: <Activity className="h-4 w-4" /> },
  { id: 'storage', label: 'Media', icon: <Film className="h-4 w-4" /> },
  { id: 'other', label: 'Productivity', icon: <Briefcase className="h-4 w-4" /> },
  { id: 'networking', label: 'Infrastructure', icon: <Server className="h-4 w-4" /> },
];

// Confetti animation component
function ConfettiExplosion() {
  return (
    <div className="fixed inset-0 pointer-events-none z-50 flex items-center justify-center">
      <div className="confetti-container">
        {Array.from({ length: 50 }).map((_, i) => (
          <div
            key={i}
            className="confetti-piece"
            style={{
              '--delay': `${Math.random() * 0.5}s`,
              '--rotation': `${Math.random() * 360}deg`,
              '--x': `${(Math.random() - 0.5) * 400}px`,
              '--y': `${Math.random() * -400 - 100}px`,
              backgroundColor: ['#ff6b6b', '#4ecdc4', '#45b7d1', '#96ceb4', '#feca57', '#ff9ff3'][
                Math.floor(Math.random() * 6)
              ],
            } as React.CSSProperties}
          />
        ))}
      </div>
      <style>{`
        .confetti-container {
          position: relative;
          width: 1px;
          height: 1px;
        }
        .confetti-piece {
          position: absolute;
          width: 10px;
          height: 10px;
          border-radius: 2px;
          animation: confetti-fall 1s ease-out forwards;
          animation-delay: var(--delay);
          opacity: 0;
        }
        @keyframes confetti-fall {
          0% {
            opacity: 1;
            transform: translate(0, 0) rotate(0deg) scale(1);
          }
          100% {
            opacity: 0;
            transform: translate(var(--x), var(--y)) rotate(var(--rotation)) scale(0.5);
          }
        }
      `}</style>
    </div>
  );
}

// App logo placeholder
function AppLogo({ name, logo }: { name: string; logo?: string }) {
  if (logo) {
    return (
      <img
        src={logo}
        alt={name}
        className="h-12 w-12 rounded-lg object-contain"
      />
    );
  }

  return (
    <div className="h-12 w-12 rounded-lg bg-primary/10 flex items-center justify-center">
      <Package className="h-6 w-6 text-primary" />
    </div>
  );
}

// Deployment status type
type DeploymentStatus = 'idle' | 'deploying' | 'success' | 'error';

export function MarketplacePage() {
  // State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<MarketplaceCategory | 'all'>('all');
  const [selectedApp, setSelectedApp] = useState<MarketplaceApp | null>(null);
  const [isDeployModalOpen, setIsDeployModalOpen] = useState(false);
  const [deploymentStatus, setDeploymentStatus] = useState<DeploymentStatus>('idle');
  const [deploymentProgress, setDeploymentProgress] = useState(0);
  const [showConfetti, setShowConfetti] = useState(false);

  // Form state
  const [stackName, setStackName] = useState('');
  const [envVariables, setEnvVariables] = useState<Record<string, string>>({});
  const [portMappings, setPortMappings] = useState<Record<number, number>>({});

  // Fetch marketplace apps
  const {
    data: appsData,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['marketplace-apps'],
    queryFn: () => apiHelpers.get<ApiResponse<MarketplaceApp[]>>('/marketplace/apps'),
  });

  const apps = appsData?.data ?? [];

  // Filter apps based on search and category
  const filteredApps = useMemo(() => {
    return apps.filter((app) => {
      const matchesSearch =
        searchQuery === '' ||
        app.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        app.description.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesCategory =
        selectedCategory === 'all' || app.categories.includes(selectedCategory);

      return matchesSearch && matchesCategory;
    });
  }, [apps, searchQuery, selectedCategory]);

  // Deploy mutation
  const deployMutation = useMutation({
    mutationFn: (data: DeployMarketplaceAppRequest) =>
      apiHelpers.post<ApiResponse<{ stackId: string }>>('/marketplace/deploy', data),
    onMutate: () => {
      setDeploymentStatus('deploying');
      setDeploymentProgress(0);

      // Simulate progress
      const interval = setInterval(() => {
        setDeploymentProgress((prev) => {
          if (prev >= 90) {
            clearInterval(interval);
            return prev;
          }
          return prev + Math.random() * 20;
        });
      }, 500);

      return { interval };
    },
    onSuccess: (_, __, context) => {
      if (context?.interval) clearInterval(context.interval);
      setDeploymentProgress(100);
      setDeploymentStatus('success');
      setShowConfetti(true);
      setTimeout(() => setShowConfetti(false), 2000);
    },
    onError: (_, __, context) => {
      if (context?.interval) clearInterval(context.interval);
      setDeploymentStatus('error');
    },
  });

  const openDeployModal = (app: MarketplaceApp) => {
    setSelectedApp(app);
    setStackName(app.slug);
    setDeploymentStatus('idle');
    setDeploymentProgress(0);

    // Initialize env variables with defaults
    const initialEnv: Record<string, string> = {};
    app.environment.forEach((env) => {
      initialEnv[env.name] = env.default || '';
    });
    setEnvVariables(initialEnv);

    // Initialize port mappings
    const initialPorts: Record<number, number> = {};
    app.ports.forEach((port) => {
      initialPorts[port.container] = port.host || port.container;
    });
    setPortMappings(initialPorts);

    setIsDeployModalOpen(true);
  };

  const closeDeployModal = () => {
    setIsDeployModalOpen(false);
    setSelectedApp(null);
    setStackName('');
    setEnvVariables({});
    setPortMappings({});
    setDeploymentStatus('idle');
    setDeploymentProgress(0);
  };

  const handleDeploy = () => {
    if (!selectedApp) return;

    deployMutation.mutate({
      appId: selectedApp.id,
      name: stackName,
      environment: envVariables,
      ports: portMappings,
    });
  };

  const getCategoryBadgeColor = (category: MarketplaceCategory): string => {
    const colors: Record<MarketplaceCategory, string> = {
      databases: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300',
      'web-servers': 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300',
      monitoring: 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-300',
      storage: 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-300',
      development: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300',
      networking: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900 dark:text-cyan-300',
      security: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300',
      messaging: 'bg-pink-100 text-pink-800 dark:bg-pink-900 dark:text-pink-300',
      other: 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300',
    };
    return colors[category] || colors.other;
  };

  // Loading skeleton
  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Marketplace" description="Deploy popular applications with one click" />
        <div className="flex gap-6">
          <div className="w-48 space-y-2">
            {CATEGORIES.map((cat) => (
              <Skeleton key={cat.id} className="h-10 w-full" />
            ))}
          </div>
          <div className="flex-1">
            <Skeleton className="h-10 w-full mb-6" />
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <Card key={i}>
                  <CardHeader>
                    <Skeleton className="h-12 w-12 rounded-lg" />
                    <Skeleton className="h-6 w-32 mt-4" />
                    <Skeleton className="h-4 w-full" />
                  </CardHeader>
                  <CardFooter>
                    <Skeleton className="h-9 w-full" />
                  </CardFooter>
                </Card>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader title="Marketplace" description="Deploy popular applications with one click" />
        <Card className="border-destructive">
          <CardContent className="flex items-center gap-3 pt-6">
            <AlertCircle className="h-5 w-5 text-destructive" />
            <p className="text-destructive">
              Failed to load marketplace apps. Please try again later.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {showConfetti && <ConfettiExplosion />}

      <PageHeader title="Marketplace" description="Deploy popular applications with one click" />

      <div className="flex flex-col gap-6 lg:flex-row">
        {/* Category Sidebar - Desktop */}
        <div className="hidden lg:block w-48 space-y-1">
          {CATEGORIES.map((category) => (
            <Button
              key={category.id}
              variant={selectedCategory === category.id ? 'secondary' : 'ghost'}
              className="w-full justify-start"
              onClick={() => setSelectedCategory(category.id)}
            >
              {category.icon}
              <span className="ml-2">{category.label}</span>
            </Button>
          ))}
        </div>

        {/* Category Tabs - Mobile */}
        <div className="lg:hidden">
          <Tabs
            value={selectedCategory}
            onValueChange={(v) => setSelectedCategory(v as MarketplaceCategory | 'all')}
          >
            <TabsList className="w-full flex-wrap h-auto gap-1 p-1">
              {CATEGORIES.map((category) => (
                <TabsTrigger
                  key={category.id}
                  value={category.id}
                  className="flex-1 min-w-[80px]"
                >
                  {category.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>

        {/* Main Content */}
        <div className="flex-1 space-y-6">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search applications..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>

          {/* Apps Grid */}
          {filteredApps.length === 0 ? (
            <Card className="flex flex-col items-center justify-center py-16">
              <Package className="h-16 w-16 text-muted-foreground/50" />
              <h3 className="mt-4 text-lg font-semibold">No applications found</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                Try adjusting your search or filter criteria.
              </p>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredApps.map((app) => (
                <Card
                  key={app.id}
                  className="flex flex-col hover:border-primary/50 transition-colors cursor-pointer"
                  onClick={() => openDeployModal(app)}
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-start gap-4">
                      <AppLogo name={app.name} logo={app.logo} />
                      <div className="flex-1 min-w-0">
                        <CardTitle className="text-lg truncate">{app.name}</CardTitle>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {app.categories.slice(0, 2).map((cat) => (
                            <span
                              key={cat}
                              className={cn(
                                'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
                                getCategoryBadgeColor(cat)
                              )}
                            >
                              {cat}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="flex-1">
                    <CardDescription className="line-clamp-2">
                      {app.description}
                    </CardDescription>
                  </CardContent>
                  <CardFooter className="border-t pt-4">
                    <Button className="w-full" onClick={(e) => {
                      e.stopPropagation();
                      openDeployModal(app);
                    }}>
                      <Rocket className="h-4 w-4 mr-2" />
                      Deploy
                    </Button>
                  </CardFooter>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Deploy Modal */}
      <Dialog open={isDeployModalOpen} onOpenChange={(open) => !open && closeDeployModal()}>
        <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <div className="flex items-center gap-4">
              {selectedApp && <AppLogo name={selectedApp.name} logo={selectedApp.logo} />}
              <div>
                <DialogTitle>Deploy {selectedApp?.name}</DialogTitle>
                <DialogDescription className="mt-1">
                  {selectedApp?.description}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <ScrollArea className="flex-1 -mx-6 px-6">
            {deploymentStatus === 'success' ? (
              <div className="flex flex-col items-center justify-center py-12">
                <div className="h-16 w-16 rounded-full bg-green-100 dark:bg-green-900 flex items-center justify-center">
                  <CheckCircle2 className="h-8 w-8 text-green-600 dark:text-green-400" />
                </div>
                <h3 className="mt-4 text-lg font-semibold">Deployment Successful!</h3>
                <p className="mt-2 text-sm text-muted-foreground text-center">
                  Your {selectedApp?.name} stack is now running.
                </p>
                <Button
                  className="mt-6"
                  onClick={() => (window.location.href = '/stacks')}
                >
                  View Stacks
                </Button>
              </div>
            ) : deploymentStatus === 'deploying' ? (
              <div className="flex flex-col items-center justify-center py-12">
                <Loader2 className="h-12 w-12 animate-spin text-primary" />
                <h3 className="mt-4 text-lg font-semibold">Deploying {selectedApp?.name}...</h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  This may take a few moments.
                </p>
                <div className="w-full max-w-xs mt-6">
                  <Progress value={deploymentProgress} className="h-2" />
                  <p className="text-sm text-center text-muted-foreground mt-2">
                    {Math.round(deploymentProgress)}%
                  </p>
                </div>
              </div>
            ) : deploymentStatus === 'error' ? (
              <div className="flex flex-col items-center justify-center py-12">
                <div className="h-16 w-16 rounded-full bg-red-100 dark:bg-red-900 flex items-center justify-center">
                  <AlertCircle className="h-8 w-8 text-red-600 dark:text-red-400" />
                </div>
                <h3 className="mt-4 text-lg font-semibold">Deployment Failed</h3>
                <p className="mt-2 text-sm text-muted-foreground text-center">
                  Something went wrong. Please try again.
                </p>
                <Button
                  variant="outline"
                  className="mt-6"
                  onClick={() => setDeploymentStatus('idle')}
                >
                  Try Again
                </Button>
              </div>
            ) : (
              <div className="space-y-6 py-4">
                {/* Stack Name */}
                <div className="space-y-2">
                  <Label htmlFor="stack-name">Stack Name</Label>
                  <Input
                    id="stack-name"
                    value={stackName}
                    onChange={(e) => setStackName(e.target.value)}
                    placeholder="my-app"
                  />
                  <p className="text-xs text-muted-foreground">
                    A unique name for this deployment.
                  </p>
                </div>

                {/* Environment Variables */}
                {selectedApp && selectedApp.environment.length > 0 && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <Label>Environment Variables</Label>
                      {selectedApp.documentation && (
                        <a
                          href={selectedApp.documentation}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-primary hover:underline flex items-center gap-1"
                        >
                          Documentation
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                    <div className="space-y-3">
                      {selectedApp.environment.map((envVar: MarketplaceAppEnvVar) => (
                        <div key={envVar.name} className="space-y-1.5">
                          <div className="flex items-center gap-2">
                            <Label
                              htmlFor={`env-${envVar.name}`}
                              className="text-sm font-mono"
                            >
                              {envVar.name}
                            </Label>
                            {envVar.required && (
                              <Badge variant="destructive" className="text-xs px-1 py-0">
                                Required
                              </Badge>
                            )}
                            {envVar.secret && (
                              <Badge variant="secondary" className="text-xs px-1 py-0">
                                Secret
                              </Badge>
                            )}
                          </div>
                          <Input
                            id={`env-${envVar.name}`}
                            type={envVar.secret ? 'password' : 'text'}
                            value={envVariables[envVar.name] || ''}
                            onChange={(e) =>
                              setEnvVariables((prev) => ({
                                ...prev,
                                [envVar.name]: e.target.value,
                              }))
                            }
                            placeholder={envVar.default || `Enter ${envVar.name}`}
                          />
                          <p className="text-xs text-muted-foreground">
                            {envVar.description}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Port Configuration */}
                {selectedApp && selectedApp.ports.length > 0 && (
                  <div className="space-y-4">
                    <Label>Port Configuration</Label>
                    <div className="space-y-3">
                      {selectedApp.ports.map((port) => (
                        <div
                          key={port.container}
                          className="flex items-center gap-3"
                        >
                          <div className="flex-1">
                            <Label
                              htmlFor={`port-${port.container}`}
                              className="text-sm"
                            >
                              Host Port
                            </Label>
                            <Input
                              id={`port-${port.container}`}
                              type="number"
                              value={portMappings[port.container] || ''}
                              onChange={(e) =>
                                setPortMappings((prev) => ({
                                  ...prev,
                                  [port.container]: parseInt(e.target.value) || 0,
                                }))
                              }
                            />
                          </div>
                          <span className="mt-6 text-muted-foreground">:</span>
                          <div className="flex-1">
                            <Label className="text-sm">Container Port</Label>
                            <Input
                              value={port.container}
                              disabled
                              className="bg-muted"
                            />
                          </div>
                          {port.description && (
                            <p className="flex-1 text-xs text-muted-foreground mt-6">
                              {port.description}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </ScrollArea>

          {deploymentStatus === 'idle' && (
            <DialogFooter className="mt-4">
              <Button variant="outline" onClick={closeDeployModal}>
                Cancel
              </Button>
              <Button
                onClick={handleDeploy}
                disabled={!stackName}
              >
                <Rocket className="h-4 w-4 mr-2" />
                Deploy
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default MarketplacePage;
