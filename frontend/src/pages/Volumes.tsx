import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Search,
  Plus,
  Trash2,
  Loader2,
  HardDrive,
  MoreHorizontal,
  Eraser,
  FolderOpen,
  Database,
} from 'lucide-react';

import { PageHeader } from '@/components/layout';
import {
  Button,
  Input,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Label,
  Skeleton,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  Badge,
} from '@/components/ui';
import { api } from '@/services/api';
import { formatRelativeTime } from '@/lib/utils';
import type { Volume, CreateVolumeRequest } from '@/types';

const VOLUME_DRIVERS = [
  { value: 'local', label: 'Local' },
  { value: 'nfs', label: 'NFS' },
  { value: 'cifs', label: 'CIFS' },
];

export default function VolumesPage() {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [newVolumeName, setNewVolumeName] = useState('');
  const [newVolumeDriver, setNewVolumeDriver] = useState('local');

  // Fetch volumes
  const {
    data: volumesData,
    isLoading,
    error,
  } = useQuery<{ volumes: Volume[]; total: number }>({
    queryKey: ['volumes'],
    queryFn: async () => {
      const response = await api.get<{ volumes: Volume[]; total: number }>('/volumes');
      return response.data;
    },
  });

  const volumes = volumesData?.volumes ?? [];

  // Create volume mutation
  const createVolumeMutation = useMutation({
    mutationFn: async (request: CreateVolumeRequest) => {
      const response = await api.post('/volumes', request);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['volumes'] });
      toast.success('Volume created successfully');
      setCreateDialogOpen(false);
      setNewVolumeName('');
      setNewVolumeDriver('local');
    },
    onError: (error: Error) => {
      toast.error(`Failed to create volume: ${error.message}`);
    },
  });

  // Remove volume mutation
  const removeVolumeMutation = useMutation({
    mutationFn: async (volumeName: string) => {
      const response = await api.delete(`/volumes/${volumeName}`);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['volumes'] });
      toast.success('Volume removed successfully');
    },
    onError: (error: Error) => {
      toast.error(`Failed to remove volume: ${error.message}`);
    },
  });

  // Prune volumes mutation
  const pruneVolumesMutation = useMutation({
    mutationFn: async () => {
      const response = await api.post('/volumes/prune');
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['volumes'] });
      toast.success('Unused volumes pruned successfully');
    },
    onError: (error: Error) => {
      toast.error(`Failed to prune volumes: ${error.message}`);
    },
  });

  // Filter volumes based on search query
  const filteredVolumes = useMemo(() => {
    if (!searchQuery.trim()) return volumes;
    const query = searchQuery.toLowerCase();
    return volumes.filter((volume) => {
      return (
        volume.name.toLowerCase().includes(query) ||
        volume.driver.toLowerCase().includes(query) ||
        volume.mountpoint.toLowerCase().includes(query)
      );
    });
  }, [volumes, searchQuery]);

  const handleCreateVolume = () => {
    if (!newVolumeName.trim()) {
      toast.error('Please enter a volume name');
      return;
    }
    createVolumeMutation.mutate({
      name: newVolumeName,
      driver: newVolumeDriver,
    });
  };

  const handleBrowseVolume = (volume: Volume) => {
    toast.info(`Browse volume ${volume.name} - Feature coming soon`);
  };

  // Loading state
  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Volumes" description="Manage Docker volumes" />
        <div className="space-y-4">
          {[...Array(5)].map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader title="Volumes" description="Manage Docker volumes" />
        <Card>
          <CardContent className="py-10">
            <div className="text-center text-muted-foreground">
              <p>Failed to load volumes</p>
              <p className="text-sm">{(error as Error).message}</p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Volumes"
        description="Manage Docker volumes"
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => pruneVolumesMutation.mutate()}
              disabled={pruneVolumesMutation.isPending}
            >
              {pruneVolumesMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Eraser className="h-4 w-4" />
              )}
              Prune
            </Button>
            <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
              <DialogTrigger asChild>
                <Button>
                  <Plus className="h-4 w-4" />
                  Create Volume
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Create Volume</DialogTitle>
                  <DialogDescription>
                    Create a new Docker volume for persistent storage
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor="volumeName">Name</Label>
                    <Input
                      id="volumeName"
                      placeholder="e.g., my-data-volume"
                      value={newVolumeName}
                      onChange={(e) => setNewVolumeName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="volumeDriver">Driver</Label>
                    <Select
                      value={newVolumeDriver}
                      onValueChange={setNewVolumeDriver}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select a driver" />
                      </SelectTrigger>
                      <SelectContent>
                        {VOLUME_DRIVERS.map((driver) => (
                          <SelectItem key={driver.value} value={driver.value}>
                            {driver.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <DialogFooter>
                  <Button
                    variant="outline"
                    onClick={() => setCreateDialogOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={handleCreateVolume}
                    disabled={createVolumeMutation.isPending}
                  >
                    {createVolumeMutation.isPending ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Creating...
                      </>
                    ) : (
                      <>
                        <Plus className="h-4 w-4" />
                        Create
                      </>
                    )}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        }
      />

      {/* Search */}
      <div className="flex items-center gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search volumes..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
      </div>

      {/* Empty State */}
      {filteredVolumes.length === 0 ? (
        <Card>
          <CardContent className="py-10">
            <div className="flex flex-col items-center justify-center text-center">
              <Database className="h-12 w-12 text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold">No volumes found</h3>
              <p className="text-sm text-muted-foreground mt-1">
                {searchQuery
                  ? 'Try adjusting your search query'
                  : 'Create a volume to get started'}
              </p>
              {!searchQuery && (
                <Button
                  className="mt-4"
                  onClick={() => setCreateDialogOpen(true)}
                >
                  <Plus className="h-4 w-4" />
                  Create Volume
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      ) : (
        /* Table View */
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                    Name
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                    Driver
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                    Mountpoint
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                    Created
                  </th>
                  <th className="px-4 py-3 text-right text-sm font-medium text-muted-foreground">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredVolumes.map((volume) => (
                  <tr key={volume.name} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <HardDrive className="h-4 w-4 text-muted-foreground" />
                        <span className="font-medium">{volume.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="secondary">{volume.driver}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="text-sm text-muted-foreground cursor-help max-w-xs truncate block">
                              {volume.mountpoint}
                            </span>
                          </TooltipTrigger>
                          <TooltipContent side="bottom" className="max-w-md">
                            <p className="break-all">{volume.mountpoint}</p>
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    </td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">
                      {formatRelativeTime(volume.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onClick={() => handleBrowseVolume(volume)}
                            disabled
                          >
                            <FolderOpen className="h-4 w-4 mr-2" />
                            Browse
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => removeVolumeMutation.mutate(volume.name)}
                            className="text-destructive"
                          >
                            <Trash2 className="h-4 w-4 mr-2" />
                            Remove
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
