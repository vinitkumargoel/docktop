import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Container,
  Image,
  HardDrive,
  Network,
  TrendingUp,
  TrendingDown,
  Play,
  Square,
  Plus,
  Download,
  Clock,
  Cpu,
  MemoryStick,
} from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';

import { PageHeader } from '@/components/layout';
import { MainLayout } from '@/components/layout';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Button,
  Skeleton,
  Badge,
} from '@/components/ui';
import { api } from '@/services/api';
import type { Container as ContainerType, SystemStats } from '@/types';

// Dashboard data interface
interface DashboardData {
  stats: SystemStats;
  recentContainers: ContainerType[];
  totalImageSize: number;
}

// Fetch dashboard data
const fetchDashboardData = async (): Promise<DashboardData> => {
  const response = await api.get<{ data: DashboardData }>('/system/dashboard');
  return response.data.data;
};

// Format bytes to human readable
const formatBytes = (bytes: number): string => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
};

// Format relative time
const formatRelativeTime = (dateString: string): string => {
  const date = new Date(dateString);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (days > 0) return `${days}d ago`;
  if (hours > 0) return `${hours}h ago`;
  if (minutes > 0) return `${minutes}m ago`;
  return 'Just now';
};

// Stats Card Component
interface StatsCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ReactNode;
  trend?: 'up' | 'down' | 'neutral';
  trendValue?: string;
  isLoading?: boolean;
}

function StatsCard({
  title,
  value,
  subtitle,
  icon,
  trend,
  trendValue,
  isLoading,
}: StatsCardProps) {
  if (isLoading) {
    return (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-8 w-8 rounded-md" />
        </CardHeader>
        <CardContent>
          <Skeleton className="mb-1 h-7 w-16" />
          <Skeleton className="h-3 w-20" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {title}
        </CardTitle>
        <div className="rounded-md bg-primary/10 p-2 text-primary">{icon}</div>
      </CardHeader>
      <CardContent>
        <div className="flex items-baseline gap-2">
          <div className="text-2xl font-bold">{value}</div>
          {trend && trendValue && (
            <div
              className={`flex items-center text-xs ${
                trend === 'up'
                  ? 'text-green-500'
                  : trend === 'down'
                    ? 'text-red-500'
                    : 'text-muted-foreground'
              }`}
            >
              {trend === 'up' ? (
                <TrendingUp className="mr-1 h-3 w-3" />
              ) : trend === 'down' ? (
                <TrendingDown className="mr-1 h-3 w-3" />
              ) : null}
              {trendValue}
            </div>
          )}
        </div>
        {subtitle && (
          <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>
        )}
      </CardContent>
    </Card>
  );
}

// Gauge Chart Component
interface GaugeChartProps {
  title: string;
  value: number;
  label: string;
  color: string;
  icon: React.ReactNode;
  isLoading?: boolean;
}

function GaugeChart({
  title,
  value,
  label,
  color,
  icon,
  isLoading,
}: GaugeChartProps) {
  const data = [
    { name: 'Used', value: value },
    { name: 'Free', value: 100 - value },
  ];

  if (isLoading) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center gap-2">
            <Skeleton className="h-5 w-5" />
            <Skeleton className="h-5 w-24" />
          </div>
        </CardHeader>
        <CardContent className="flex items-center justify-center pb-6">
          <Skeleton className="h-40 w-40 rounded-full" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center gap-2 text-muted-foreground">
          {icon}
          <CardTitle className="text-sm font-medium">{title}</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col items-center pb-6">
        <div className="relative h-40 w-40">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                cx="50%"
                cy="50%"
                innerRadius={50}
                outerRadius={70}
                startAngle={90}
                endAngle={-270}
                dataKey="value"
                strokeWidth={0}
              >
                <Cell fill={color} />
                <Cell fill="hsl(var(--muted))" />
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-bold">{value.toFixed(1)}%</span>
            <span className="text-xs text-muted-foreground">{label}</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// Container Status Badge
function ContainerStatusBadge({ state }: { state: string }) {
  const statusConfig: Record<
    string,
    { variant: 'default' | 'secondary' | 'destructive' | 'outline'; icon: React.ReactNode }
  > = {
    running: {
      variant: 'default',
      icon: <Play className="mr-1 h-3 w-3" />,
    },
    stopped: {
      variant: 'secondary',
      icon: <Square className="mr-1 h-3 w-3" />,
    },
    exited: {
      variant: 'destructive',
      icon: <Square className="mr-1 h-3 w-3" />,
    },
    paused: {
      variant: 'outline',
      icon: <Square className="mr-1 h-3 w-3" />,
    },
  };

  const config = statusConfig[state] || statusConfig.stopped;

  return (
    <Badge variant={config.variant} className="capitalize">
      {config.icon}
      {state}
    </Badge>
  );
}

// Recent Containers Table
interface RecentContainersTableProps {
  containers: ContainerType[];
  isLoading?: boolean;
}

function RecentContainersTable({
  containers,
  isLoading,
}: RecentContainersTableProps) {
  if (isLoading) {
    return (
      <div className="space-y-3">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="flex items-center justify-between rounded-lg border p-3">
            <div className="flex items-center gap-3">
              <Skeleton className="h-8 w-8 rounded" />
              <div className="space-y-1">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-24" />
              </div>
            </div>
            <Skeleton className="h-6 w-20" />
          </div>
        ))}
      </div>
    );
  }

  if (containers.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-center">
        <Container className="mb-2 h-10 w-10 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">No containers yet</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {containers.map((container) => (
        <div
          key={container.id}
          className="flex items-center justify-between rounded-lg border p-3 transition-colors hover:bg-muted/50"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded bg-primary/10 text-primary">
              <Container className="h-4 w-4" />
            </div>
            <div>
              <p className="font-medium">{container.name}</p>
              <p className="text-xs text-muted-foreground">{container.image}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden text-right text-xs text-muted-foreground sm:block">
              <Clock className="mr-1 inline h-3 w-3" />
              {formatRelativeTime(container.created)}
            </div>
            <ContainerStatusBadge state={container.state} />
          </div>
        </div>
      ))}
    </div>
  );
}

// Quick Actions Component
function QuickActions() {
  const navigate = useNavigate();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Quick Actions</CardTitle>
        <CardDescription>Common tasks you can perform</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2">
        <Button
          variant="outline"
          className="h-auto justify-start gap-3 p-4"
          onClick={() => navigate('/containers?action=create')}
        >
          <div className="rounded-md bg-blue-500/10 p-2 text-blue-500">
            <Plus className="h-4 w-4" />
          </div>
          <div className="text-left">
            <p className="font-medium">Create Container</p>
            <p className="text-xs text-muted-foreground">
              Start a new container from an image
            </p>
          </div>
        </Button>
        <Button
          variant="outline"
          className="h-auto justify-start gap-3 p-4"
          onClick={() => navigate('/images?action=pull')}
        >
          <div className="rounded-md bg-green-500/10 p-2 text-green-500">
            <Download className="h-4 w-4" />
          </div>
          <div className="text-left">
            <p className="font-medium">Pull Image</p>
            <p className="text-xs text-muted-foreground">
              Download an image from a registry
            </p>
          </div>
        </Button>
      </CardContent>
    </Card>
  );
}

// Main Dashboard Component
export default function DashboardPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard'],
    queryFn: fetchDashboardData,
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  // Default values for when data is loading or unavailable
  const stats = data?.stats ?? {
    cpuUsage: 0,
    memoryUsage: 0,
    memoryTotal: 0,
    containersRunning: 0,
    containersStopped: 0,
    imagesCount: 0,
    volumesCount: 0,
    networksCount: 0,
    diskUsage: 0,
    diskTotal: 0,
    networkRx: 0,
    networkTx: 0,
  };

  const recentContainers = data?.recentContainers ?? [];
  const totalImageSize = data?.totalImageSize ?? 0;

  return (
    <MainLayout>
      <div className="space-y-6">
        <PageHeader
          title="Dashboard"
          description="Overview of your Docker environment"
        />

        {/* Error State */}
        {error && (
          <Card className="border-destructive bg-destructive/10">
            <CardContent className="flex items-center gap-2 py-4 text-destructive">
              <span>Failed to load dashboard data. Please try again later.</span>
            </CardContent>
          </Card>
        )}

        {/* Stats Grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatsCard
            title="Containers"
            value={stats.containersRunning + stats.containersStopped}
            subtitle={`${stats.containersRunning} running / ${stats.containersStopped} stopped`}
            icon={<Container className="h-4 w-4" />}
            trend={stats.containersRunning > 0 ? 'up' : 'neutral'}
            trendValue={stats.containersRunning > 0 ? 'Active' : 'Idle'}
            isLoading={isLoading}
          />
          <StatsCard
            title="Images"
            value={stats.imagesCount}
            subtitle={`Total size: ${formatBytes(totalImageSize)}`}
            icon={<Image className="h-4 w-4" />}
            isLoading={isLoading}
          />
          <StatsCard
            title="Volumes"
            value={stats.volumesCount}
            subtitle="Persistent storage"
            icon={<HardDrive className="h-4 w-4" />}
            isLoading={isLoading}
          />
          <StatsCard
            title="Networks"
            value={stats.networksCount}
            subtitle="Container networks"
            icon={<Network className="h-4 w-4" />}
            isLoading={isLoading}
          />
        </div>

        {/* Charts Row */}
        <div className="grid gap-4 md:grid-cols-2">
          <GaugeChart
            title="CPU Usage"
            value={stats.cpuUsage}
            label="System CPU"
            color="hsl(var(--chart-1))"
            icon={<Cpu className="h-4 w-4" />}
            isLoading={isLoading}
          />
          <GaugeChart
            title="Memory Usage"
            value={
              stats.memoryTotal > 0
                ? (stats.memoryUsage / stats.memoryTotal) * 100
                : 0
            }
            label={`${formatBytes(stats.memoryUsage)} / ${formatBytes(stats.memoryTotal)}`}
            color="hsl(var(--chart-2))"
            icon={<MemoryStick className="h-4 w-4" />}
            isLoading={isLoading}
          />
        </div>

        {/* Bottom Row */}
        <div className="grid gap-4 lg:grid-cols-3">
          {/* Recent Containers */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-lg">Recent Containers</CardTitle>
              <CardDescription>
                Your last 5 containers
              </CardDescription>
            </CardHeader>
            <CardContent>
              <RecentContainersTable
                containers={recentContainers.slice(0, 5)}
                isLoading={isLoading}
              />
            </CardContent>
          </Card>

          {/* Quick Actions */}
          <QuickActions />
        </div>
      </div>
    </MainLayout>
  );
}
