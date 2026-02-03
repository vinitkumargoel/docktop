import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow, format } from 'date-fns';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  ArrowLeft,
  Play,
  Square,
  RotateCcw,
  Trash2,
  Download,
  Search,
  Clock,
  Network,
  HardDrive,
  Tag,
  Terminal,
  Copy,
  Check,
} from 'lucide-react';

import { PageHeader } from '@/components/layout';
import {
  Button,
  Badge,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  Input,
  Switch,
  Label,
  ScrollArea,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from '@/components/ui';
import { api } from '@/services/api';
import { truncateId, formatBytes } from '@/lib/utils';
import type { Container, ContainerStats, ContainerStatus } from '@/types';

// Status badge component
function StatusBadge({ state }: { state: ContainerStatus }) {
  const variants: Record<ContainerStatus, { variant: 'default' | 'secondary' | 'destructive' | 'outline'; label: string }> = {
    running: { variant: 'default', label: 'Running' },
    stopped: { variant: 'secondary', label: 'Stopped' },
    paused: { variant: 'outline', label: 'Paused' },
    restarting: { variant: 'outline', label: 'Restarting' },
    exited: { variant: 'destructive', label: 'Exited' },
    dead: { variant: 'destructive', label: 'Dead' },
    created: { variant: 'secondary', label: 'Created' },
  };

  const config = variants[state] || variants.stopped;

  return (
    <Badge variant={config.variant} className="ml-2">
      {config.label}
    </Badge>
  );
}

// Info item component
function InfoItem({ label, value, copyable = false }: { label: string; value: string | React.ReactNode; copyable?: boolean }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (typeof value === 'string') {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <span className="text-sm text-muted-foreground">{label}</span>
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium break-all">{value}</span>
        {copyable && typeof value === 'string' && (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <button onClick={handleCopy} className="text-muted-foreground hover:text-foreground">
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </TooltipTrigger>
              <TooltipContent>{copied ? 'Copied!' : 'Copy'}</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
      </div>
    </div>
  );
}

// Overview Tab Component
function OverviewTab({ container }: { container: Container }) {
  return (
    <div className="grid gap-6">
      {/* Container Info */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Container Information</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <InfoItem label="Container ID" value={container.id} copyable />
          <InfoItem label="Name" value={container.name} />
          <InfoItem label="Image" value={container.image} />
          <InfoItem label="Image ID" value={truncateId(container.imageId)} copyable />
          <InfoItem label="Command" value={container.command} />
          <InfoItem label="Created" value={formatDistanceToNow(new Date(container.created), { addSuffix: true })} />
          <InfoItem label="Status" value={container.status} />
        </CardContent>
      </Card>

      {/* Ports */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Network className="h-4 w-4" />
            Ports
          </CardTitle>
        </CardHeader>
        <CardContent>
          {container.ports.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {container.ports.map((port, idx) => (
                <Badge key={idx} variant="secondary">
                  {port.ip && `${port.ip}:`}
                  {port.publicPort ? `${port.publicPort}:` : ''}
                  {port.privatePort}/{port.type}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No ports exposed</p>
          )}
        </CardContent>
      </Card>

      {/* Mounts */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <HardDrive className="h-4 w-4" />
            Mounts
          </CardTitle>
        </CardHeader>
        <CardContent>
          {container.mounts.length > 0 ? (
            <div className="space-y-2">
              {container.mounts.map((mount, idx) => (
                <div key={idx} className="flex flex-col gap-1 p-3 bg-muted rounded-md">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-xs">
                      {mount.type}
                    </Badge>
                    <Badge variant={mount.rw ? 'default' : 'secondary'} className="text-xs">
                      {mount.rw ? 'Read/Write' : 'Read Only'}
                    </Badge>
                  </div>
                  <div className="text-sm">
                    <span className="text-muted-foreground">Source:</span> {mount.source}
                  </div>
                  <div className="text-sm">
                    <span className="text-muted-foreground">Destination:</span> {mount.destination}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No mounts configured</p>
          )}
        </CardContent>
      </Card>

      {/* Networks */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Network className="h-4 w-4" />
            Networks
          </CardTitle>
        </CardHeader>
        <CardContent>
          {Object.keys(container.networks).length > 0 ? (
            <div className="space-y-2">
              {Object.entries(container.networks).map(([name, network]) => (
                <div key={name} className="p-3 bg-muted rounded-md">
                  <div className="font-medium mb-2">{name}</div>
                  <div className="grid gap-2 sm:grid-cols-2 text-sm">
                    <div>
                      <span className="text-muted-foreground">IP Address:</span> {network.ipAddress || '-'}
                    </div>
                    <div>
                      <span className="text-muted-foreground">Gateway:</span> {network.gateway || '-'}
                    </div>
                    <div>
                      <span className="text-muted-foreground">MAC Address:</span> {network.macAddress || '-'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No networks attached</p>
          )}
        </CardContent>
      </Card>

      {/* Labels */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Tag className="h-4 w-4" />
            Labels
          </CardTitle>
        </CardHeader>
        <CardContent>
          {Object.keys(container.labels).length > 0 ? (
            <div className="space-y-2">
              {Object.entries(container.labels).map(([key, value]) => (
                <div key={key} className="flex gap-2 text-sm">
                  <span className="font-medium">{key}:</span>
                  <span className="text-muted-foreground break-all">{value}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No labels defined</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// Logs Tab Component
function LogsTab({ containerId }: { containerId: string }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [showTimestamps, setShowTimestamps] = useState(true);
  const logsEndRef = useRef<HTMLDivElement>(null);

  const { data: logs, isLoading } = useQuery({
    queryKey: ['container-logs', containerId],
    queryFn: async () => {
      const response = await api.get(`/containers/${containerId}/logs`, {
        params: { tail: 1000, timestamps: true },
      });
      return response.data;
    },
    refetchInterval: 5000,
  });

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  const handleDownload = () => {
    const content = logs?.stdout || '';
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `container-${truncateId(containerId)}-logs.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const logLines = (logs?.stdout || '')
    .split('\n')
    .filter((line: string) => {
      if (!searchQuery) return true;
      return line.toLowerCase().includes(searchQuery.toLowerCase());
    });

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="text-base">Container Logs</CardTitle>
          <div className="flex items-center gap-4">
            <div className="relative w-64">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search logs..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>
            <div className="flex items-center gap-2">
              <Switch
                id="timestamps"
                checked={showTimestamps}
                onCheckedChange={setShowTimestamps}
              />
              <Label htmlFor="timestamps" className="flex items-center gap-1">
                <Clock className="h-4 w-4" />
                Timestamps
              </Label>
            </div>
            <Button variant="outline" size="sm" onClick={handleDownload}>
              <Download className="mr-2 h-4 w-4" />
              Download
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-[500px] w-full rounded-md border bg-muted/30 p-4">
          {isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 10 }).map((_, i) => (
                <Skeleton key={i} className="h-4 w-full" />
              ))}
            </div>
          ) : logLines.length > 0 ? (
            <pre className="font-mono text-xs leading-relaxed">
              {logLines.map((line: string, idx: number) => {
                if (!showTimestamps && line.match(/^\d{4}-\d{2}-\d{2}T/)) {
                  const parts = line.split(' ');
                  parts.shift();
                  return (
                    <div key={idx} className="hover:bg-muted/50">
                      {parts.join(' ')}
                    </div>
                  );
                }
                return (
                  <div key={idx} className="hover:bg-muted/50">
                    {line}
                  </div>
                );
              })}
              <div ref={logsEndRef} />
            </pre>
          ) : (
            <p className="text-sm text-muted-foreground text-center py-8">
              No logs available
            </p>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}

// Stats Tab Component
function StatsTab({ containerId }: { containerId: string }) {
  const [statsHistory, setStatsHistory] = useState<Array<ContainerStats & { time: string }>>([]);

  const { data: stats } = useQuery<ContainerStats>({
    queryKey: ['container-stats', containerId],
    queryFn: async () => {
      const response = await api.get(`/containers/${containerId}/stats`);
      return response.data;
    },
    refetchInterval: 2000,
  });

  useEffect(() => {
    if (stats) {
      setStatsHistory((prev) => {
        const newEntry = {
          ...stats,
          time: format(new Date(), 'HH:mm:ss'),
        };
        const updated = [...prev, newEntry];
        // Keep last 30 data points
        return updated.slice(-30);
      });
    }
  }, [stats]);

  return (
    <div className="grid gap-6 md:grid-cols-2">
      {/* CPU Usage Chart */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">CPU Usage</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={250}>
            <LineChart data={statsHistory}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
              <XAxis
                dataKey="time"
                tick={{ fontSize: 10 }}
                className="text-muted-foreground"
              />
              <YAxis
                tick={{ fontSize: 10 }}
                domain={[0, 100]}
                tickFormatter={(value) => `${value}%`}
                className="text-muted-foreground"
              />
              <RechartsTooltip
                contentStyle={{
                  backgroundColor: 'hsl(var(--background))',
                  border: '1px solid hsl(var(--border))',
                  borderRadius: '6px',
                }}
                formatter={(value: number) => [`${value.toFixed(2)}%`, 'CPU']}
              />
              <Legend />
              <Line
                type="monotone"
                dataKey="cpuPercent"
                name="CPU %"
                stroke="hsl(var(--primary))"
                strokeWidth={2}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
          {stats && (
            <div className="mt-4 text-center">
              <span className="text-2xl font-bold">{stats.cpuPercent.toFixed(2)}%</span>
              <p className="text-sm text-muted-foreground">Current CPU Usage</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Memory Usage Chart */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Memory Usage</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={250}>
            <LineChart data={statsHistory}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
              <XAxis
                dataKey="time"
                tick={{ fontSize: 10 }}
                className="text-muted-foreground"
              />
              <YAxis
                tick={{ fontSize: 10 }}
                domain={[0, 100]}
                tickFormatter={(value) => `${value}%`}
                className="text-muted-foreground"
              />
              <RechartsTooltip
                contentStyle={{
                  backgroundColor: 'hsl(var(--background))',
                  border: '1px solid hsl(var(--border))',
                  borderRadius: '6px',
                }}
                formatter={(value: number) => [`${value.toFixed(2)}%`, 'Memory']}
              />
              <Legend />
              <Line
                type="monotone"
                dataKey="memoryPercent"
                name="Memory %"
                stroke="hsl(var(--chart-2))"
                strokeWidth={2}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
          {stats && (
            <div className="mt-4 text-center">
              <span className="text-2xl font-bold">
                {formatBytes(stats.memoryUsage)} / {formatBytes(stats.memoryLimit)}
              </span>
              <p className="text-sm text-muted-foreground">
                {stats.memoryPercent.toFixed(2)}% Memory Used
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Network I/O */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Network I/O</CardTitle>
        </CardHeader>
        <CardContent>
          {stats ? (
            <div className="grid grid-cols-2 gap-4">
              <div className="text-center p-4 bg-muted rounded-md">
                <p className="text-sm text-muted-foreground mb-1">Received</p>
                <p className="text-xl font-bold">{formatBytes(stats.networkRx)}</p>
              </div>
              <div className="text-center p-4 bg-muted rounded-md">
                <p className="text-sm text-muted-foreground mb-1">Transmitted</p>
                <p className="text-xl font-bold">{formatBytes(stats.networkTx)}</p>
              </div>
            </div>
          ) : (
            <Skeleton className="h-24 w-full" />
          )}
        </CardContent>
      </Card>

      {/* Block I/O */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Block I/O</CardTitle>
        </CardHeader>
        <CardContent>
          {stats ? (
            <div className="grid grid-cols-2 gap-4">
              <div className="text-center p-4 bg-muted rounded-md">
                <p className="text-sm text-muted-foreground mb-1">Read</p>
                <p className="text-xl font-bold">{formatBytes(stats.blockRead)}</p>
              </div>
              <div className="text-center p-4 bg-muted rounded-md">
                <p className="text-sm text-muted-foreground mb-1">Write</p>
                <p className="text-xl font-bold">{formatBytes(stats.blockWrite)}</p>
              </div>
            </div>
          ) : (
            <Skeleton className="h-24 w-full" />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// Inspect Tab Component
function InspectTab({ containerId }: { containerId: string }) {
  const [copied, setCopied] = useState(false);

  const { data: inspect, isLoading } = useQuery({
    queryKey: ['container-inspect', containerId],
    queryFn: async () => {
      const response = await api.get(`/containers/${containerId}/inspect`);
      return response.data;
    },
  });

  const handleCopy = async () => {
    await navigator.clipboard.writeText(JSON.stringify(inspect, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">Raw Container Data</CardTitle>
          <Button variant="outline" size="sm" onClick={handleCopy}>
            {copied ? (
              <>
                <Check className="mr-2 h-4 w-4" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="mr-2 h-4 w-4" />
                Copy JSON
              </>
            )}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-[600px] w-full rounded-md border bg-muted/30 p-4">
          {isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 20 }).map((_, i) => (
                <Skeleton key={i} className="h-4 w-full" />
              ))}
            </div>
          ) : (
            <pre className="font-mono text-xs">
              {JSON.stringify(inspect, null, 2)}
            </pre>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}

export function ContainerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [showRemoveDialog, setShowRemoveDialog] = useState(false);

  const currentTab = searchParams.get('tab') || 'overview';

  const { data: container, isLoading, error } = useQuery<Container>({
    queryKey: ['container', id],
    queryFn: async () => {
      const response = await api.get(`/containers/${id}`);
      return response.data;
    },
    enabled: !!id,
    refetchInterval: 5000,
  });

  // Container action mutations
  const startMutation = useMutation({
    mutationFn: () => api.post(`/containers/${id}/start`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['container', id] }),
  });

  const stopMutation = useMutation({
    mutationFn: () => api.post(`/containers/${id}/stop`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['container', id] }),
  });

  const restartMutation = useMutation({
    mutationFn: () => api.post(`/containers/${id}/restart`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['container', id] }),
  });

  const removeMutation = useMutation({
    mutationFn: () => api.delete(`/containers/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['containers'] });
      navigate('/containers');
    },
  });

  const handleTabChange = (value: string) => {
    setSearchParams({ tab: value });
  };

  if (error) {
    return (
      <div className="p-6">
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-destructive mb-4">Failed to load container details.</p>
            <Button variant="outline" asChild>
              <Link to="/containers">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to Containers
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isLoading || !container) {
    return (
      <div className="p-6">
        <div className="flex items-center gap-4 mb-6">
          <Skeleton className="h-10 w-10" />
          <div>
            <Skeleton className="h-8 w-48 mb-2" />
            <Skeleton className="h-4 w-32" />
          </div>
        </div>
        <Skeleton className="h-10 w-96 mb-6" />
        <div className="grid gap-6">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <PageHeader
        title={
          <div className="flex items-center">
            {container.name}
            <StatusBadge state={container.state} />
          </div>
        }
        description={`ID: ${truncateId(container.id)}`}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to="/containers">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back
              </Link>
            </Button>

            {container.state === 'running' ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => stopMutation.mutate()}
                disabled={stopMutation.isPending}
              >
                <Square className="mr-2 h-4 w-4" />
                Stop
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => startMutation.mutate()}
                disabled={startMutation.isPending}
              >
                <Play className="mr-2 h-4 w-4" />
                Start
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={() => restartMutation.mutate()}
              disabled={restartMutation.isPending}
            >
              <RotateCcw className="mr-2 h-4 w-4" />
              Restart
            </Button>

            <Button variant="outline" size="sm" asChild>
              <Link to={`/containers/${id}/terminal`}>
                <Terminal className="mr-2 h-4 w-4" />
                Terminal
              </Link>
            </Button>

            <Button
              variant="destructive"
              size="sm"
              onClick={() => setShowRemoveDialog(true)}
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Remove
            </Button>
          </div>
        }
      />

      {/* Tabs */}
      <Tabs value={currentTab} onValueChange={handleTabChange}>
        <TabsList className="mb-6">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="logs">Logs</TabsTrigger>
          <TabsTrigger value="stats">Stats</TabsTrigger>
          <TabsTrigger value="inspect">Inspect</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <OverviewTab container={container} />
        </TabsContent>

        <TabsContent value="logs">
          <LogsTab containerId={container.id} />
        </TabsContent>

        <TabsContent value="stats">
          <StatsTab containerId={container.id} />
        </TabsContent>

        <TabsContent value="inspect">
          <InspectTab containerId={container.id} />
        </TabsContent>
      </Tabs>

      {/* Remove Confirmation Dialog */}
      <Dialog open={showRemoveDialog} onOpenChange={setShowRemoveDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove Container</DialogTitle>
            <DialogDescription>
              Are you sure you want to remove the container "{container.name}"?
              This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowRemoveDialog(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                removeMutation.mutate();
                setShowRemoveDialog(false);
              }}
              disabled={removeMutation.isPending}
            >
              Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default ContainerDetailPage;
