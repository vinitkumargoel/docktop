import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import {
  Search,
  Plus,
  MoreHorizontal,
  Play,
  Square,
  RotateCcw,
  Pause,
  FileText,
  Terminal,
  Trash2,
  Box,
  CheckSquare,
  XSquare,
} from 'lucide-react';

import { PageHeader } from '@/components/layout';
import {
  Button,
  Input,
  Badge,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  Card,
  CardContent,
} from '@/components/ui';
import { api } from '@/services/api';
import { cn, truncateId } from '@/lib/utils';
import type { Container, ContainerStatus } from '@/types';

type FilterTab = 'all' | 'running' | 'stopped' | 'paused';

// Status indicator component
function StatusIndicator({ state }: { state: ContainerStatus }) {
  const colors: Record<string, string> = {
    running: 'bg-green-500',
    stopped: 'bg-gray-500',
    paused: 'bg-yellow-500',
    restarting: 'bg-blue-500',
    exited: 'bg-red-500',
    dead: 'bg-red-700',
    created: 'bg-gray-400',
  };

  return (
    <span
      className={cn(
        'inline-block h-2.5 w-2.5 rounded-full',
        colors[state] || 'bg-gray-500'
      )}
    />
  );
}

// Loading skeleton for table rows
function TableRowSkeleton() {
  return (
    <tr className="border-b">
      <td className="p-4">
        <Skeleton className="h-4 w-4" />
      </td>
      <td className="p-4">
        <div className="flex items-center gap-2">
          <Skeleton className="h-2.5 w-2.5 rounded-full" />
          <div>
            <Skeleton className="h-4 w-32 mb-1" />
            <Skeleton className="h-3 w-20" />
          </div>
        </div>
      </td>
      <td className="p-4">
        <Skeleton className="h-4 w-40" />
      </td>
      <td className="p-4">
        <Skeleton className="h-4 w-24" />
      </td>
      <td className="p-4">
        <div className="flex gap-1">
          <Skeleton className="h-5 w-16" />
          <Skeleton className="h-5 w-16" />
        </div>
      </td>
      <td className="p-4">
        <Skeleton className="h-8 w-8" />
      </td>
    </tr>
  );
}

// Empty state component
function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="rounded-full bg-muted p-6 mb-4">
        <Box className="h-12 w-12 text-muted-foreground" />
      </div>
      <h3 className="text-lg font-semibold mb-2">No containers found</h3>
      <p className="text-muted-foreground mb-6 max-w-sm">
        Get started by creating a new container or pulling an image from the registry.
      </p>
      <Button asChild>
        <Link to="/containers/create">
          <Plus className="mr-2 h-4 w-4" />
          Create Container
        </Link>
      </Button>
    </div>
  );
}

export function ContainersPage() {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Fetch containers
  const {
    data: containersData,
    isLoading,
    error,
  } = useQuery<{ containers: Container[]; total: number }>({
    queryKey: ['containers'],
    queryFn: async () => {
      const response = await api.get<{ containers: Container[]; total: number }>('/containers');
      return response.data;
    },
    refetchInterval: 5000, // Refresh every 5 seconds
  });

  // Extract containers array from response
  const containers = containersData?.containers ?? [];

  // Container action mutations
  const startMutation = useMutation({
    mutationFn: (id: string) => api.post(`/containers/${id}/start`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['containers'] }),
  });

  const stopMutation = useMutation({
    mutationFn: (id: string) => api.post(`/containers/${id}/stop`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['containers'] }),
  });

  const restartMutation = useMutation({
    mutationFn: (id: string) => api.post(`/containers/${id}/restart`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['containers'] }),
  });

  const pauseMutation = useMutation({
    mutationFn: (id: string) => api.post(`/containers/${id}/pause`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['containers'] }),
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/containers/${id}`),
    onSuccess: (_data, removedId) => {
      queryClient.invalidateQueries({ queryKey: ['containers'] });
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(removedId);
        return next;
      });
    },
  });

  // Bulk actions
  const stopAllMutation = useMutation({
    mutationFn: async () => {
      const runningContainers = containers.filter((c) => c.state === 'running');
      await Promise.all(runningContainers.map((c) => api.post(`/containers/${c.id}/stop`)));
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['containers'] }),
  });

  const removeSelectedMutation = useMutation({
    mutationFn: async () => {
      await Promise.all(Array.from(selectedIds).map((id) => api.delete(`/containers/${id}`)));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['containers'] });
      setSelectedIds(new Set());
    },
  });

  // Filter and search containers
  const filteredContainers = useMemo(() => {
    return containers.filter((container) => {
      // Filter by tab
      if (activeTab === 'running' && container.state !== 'running') return false;
      if (activeTab === 'stopped' && !['stopped', 'exited'].includes(container.state)) return false;
      if (activeTab === 'paused' && container.state !== 'paused') return false;

      // Filter by search
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        return (
          container.name.toLowerCase().includes(query) ||
          container.id.toLowerCase().includes(query) ||
          container.image.toLowerCase().includes(query)
        );
      }

      return true;
    });
  }, [containers, activeTab, searchQuery]);

  // Count containers by status
  const statusCounts = useMemo(() => {
    return {
      all: containers.length,
      running: containers.filter((c) => c.state === 'running').length,
      stopped: containers.filter((c) => ['stopped', 'exited'].includes(c.state)).length,
      paused: containers.filter((c) => c.state === 'paused').length,
    };
  }, [containers]);

  // Selection handlers
  const toggleSelection = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleAllSelection = () => {
    if (selectedIds.size === filteredContainers.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredContainers.map((c) => c.id)));
    }
  };

  const isAllSelected = filteredContainers.length > 0 && selectedIds.size === filteredContainers.length;
  const isSomeSelected = selectedIds.size > 0;

  if (error) {
    return (
      <div className="p-6">
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-destructive">Failed to load containers. Please try again.</p>
            <Button
              variant="outline"
              className="mt-4"
              onClick={() => queryClient.invalidateQueries({ queryKey: ['containers'] })}
            >
              Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-6">
      <PageHeader
        title="Containers"
        description="Manage your Docker containers"
        actions={
          <Button asChild>
            <Link to="/containers/create">
              <Plus className="mr-2 h-4 w-4" />
              Create Container
            </Link>
          </Button>
        }
      />

      {/* Search and Filters */}
      <div className="flex flex-col gap-4 mb-6 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:w-80">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search containers..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>

        <div className="flex items-center gap-2">
          {isSomeSelected && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => stopAllMutation.mutate()}
                disabled={stopAllMutation.isPending}
              >
                <Square className="mr-2 h-4 w-4" />
                Stop All Running
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => removeSelectedMutation.mutate()}
                disabled={removeSelectedMutation.isPending}
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Remove Selected ({selectedIds.size})
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Filter Tabs */}
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as FilterTab)} className="mb-6">
        <TabsList>
          <TabsTrigger value="all">
            All ({statusCounts.all})
          </TabsTrigger>
          <TabsTrigger value="running">
            Running ({statusCounts.running})
          </TabsTrigger>
          <TabsTrigger value="stopped">
            Stopped ({statusCounts.stopped})
          </TabsTrigger>
          <TabsTrigger value="paused">
            Paused ({statusCounts.paused})
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Data Table */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b bg-muted/50">
              <tr>
                <th className="p-4 text-left w-12">
                  <button
                    onClick={toggleAllSelection}
                    className="flex items-center justify-center"
                    disabled={filteredContainers.length === 0}
                  >
                    {isAllSelected ? (
                      <CheckSquare className="h-4 w-4 text-primary" />
                    ) : (
                      <XSquare className="h-4 w-4 text-muted-foreground" />
                    )}
                  </button>
                </th>
                <th className="p-4 text-left text-sm font-medium">Name</th>
                <th className="p-4 text-left text-sm font-medium">Image</th>
                <th className="p-4 text-left text-sm font-medium">Created</th>
                <th className="p-4 text-left text-sm font-medium">Ports</th>
                <th className="p-4 text-left text-sm font-medium w-12">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <>
                  <TableRowSkeleton />
                  <TableRowSkeleton />
                  <TableRowSkeleton />
                  <TableRowSkeleton />
                  <TableRowSkeleton />
                </>
              ) : filteredContainers.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <EmptyState />
                  </td>
                </tr>
              ) : (
                filteredContainers.map((container) => (
                  <tr
                    key={container.id}
                    className={cn(
                      'border-b transition-colors hover:bg-muted/50',
                      selectedIds.has(container.id) && 'bg-muted/30'
                    )}
                  >
                    <td className="p-4">
                      <button
                        onClick={() => toggleSelection(container.id)}
                        className="flex items-center justify-center"
                      >
                        {selectedIds.has(container.id) ? (
                          <CheckSquare className="h-4 w-4 text-primary" />
                        ) : (
                          <XSquare className="h-4 w-4 text-muted-foreground" />
                        )}
                      </button>
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-2">
                        <StatusIndicator state={container.state} />
                        <div>
                          <Link
                            to={`/containers/${container.id}`}
                            className="font-medium hover:underline"
                          >
                            {container.name}
                          </Link>
                          <p className="text-xs text-muted-foreground">
                            {truncateId(container.id)}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="p-4">
                      <span className="text-sm">{container.image}</span>
                    </td>
                    <td className="p-4">
                      <span className="text-sm text-muted-foreground">
                        {formatDistanceToNow(new Date(container.created), { addSuffix: true })}
                      </span>
                    </td>
                    <td className="p-4">
                      <div className="flex flex-wrap gap-1">
                        {container.ports.length > 0 ? (
                          container.ports.slice(0, 3).map((port, idx) => (
                            <Badge key={idx} variant="secondary" className="text-xs">
                              {port.publicPort ? `${port.publicPort}:` : ''}
                              {port.privatePort}/{port.type}
                            </Badge>
                          ))
                        ) : (
                          <span className="text-xs text-muted-foreground">-</span>
                        )}
                        {container.ports.length > 3 && (
                          <Badge variant="outline" className="text-xs">
                            +{container.ports.length - 3}
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="p-4">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {container.state === 'running' ? (
                            <>
                              <DropdownMenuItem
                                onClick={() => stopMutation.mutate(container.id)}
                                disabled={stopMutation.isPending}
                              >
                                <Square className="mr-2 h-4 w-4" />
                                Stop
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => pauseMutation.mutate(container.id)}
                                disabled={pauseMutation.isPending}
                              >
                                <Pause className="mr-2 h-4 w-4" />
                                Pause
                              </DropdownMenuItem>
                            </>
                          ) : container.state === 'paused' ? (
                            <DropdownMenuItem
                              onClick={() => api.post(`/containers/${container.id}/unpause`)}
                            >
                              <Play className="mr-2 h-4 w-4" />
                              Unpause
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem
                              onClick={() => startMutation.mutate(container.id)}
                              disabled={startMutation.isPending}
                            >
                              <Play className="mr-2 h-4 w-4" />
                              Start
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem
                            onClick={() => restartMutation.mutate(container.id)}
                            disabled={restartMutation.isPending}
                          >
                            <RotateCcw className="mr-2 h-4 w-4" />
                            Restart
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem asChild>
                            <Link to={`/containers/${container.id}?tab=logs`}>
                              <FileText className="mr-2 h-4 w-4" />
                              Logs
                            </Link>
                          </DropdownMenuItem>
                          <DropdownMenuItem asChild>
                            <Link to={`/containers/${container.id}/terminal`}>
                              <Terminal className="mr-2 h-4 w-4" />
                              Terminal
                            </Link>
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => removeMutation.mutate(container.id)}
                            disabled={removeMutation.isPending}
                            className="text-destructive focus:text-destructive"
                          >
                            <Trash2 className="mr-2 h-4 w-4" />
                            Remove
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export default ContainersPage;
