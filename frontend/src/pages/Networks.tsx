import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Search,
  Plus,
  Trash2,
  Loader2,
  MoreHorizontal,
  Eraser,
  Network as NetworkIcon,
  Eye,
  Server,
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
  Badge,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui';
import { api } from '@/services/api';
import { cn } from '@/lib/utils';
import type { Network, CreateNetworkRequest } from '@/types';

const NETWORK_DRIVERS = [
  { value: 'bridge', label: 'Bridge' },
  { value: 'host', label: 'Host' },
  { value: 'overlay', label: 'Overlay' },
  { value: 'macvlan', label: 'Macvlan' },
  { value: 'none', label: 'None' },
];

export default function NetworksPage() {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [inspectDialogOpen, setInspectDialogOpen] = useState(false);
  const [selectedNetwork, setSelectedNetwork] = useState<Network | null>(null);
  const [newNetworkName, setNewNetworkName] = useState('');
  const [newNetworkDriver, setNewNetworkDriver] = useState('bridge');
  const [newNetworkSubnet, setNewNetworkSubnet] = useState('');
  const [newNetworkGateway, setNewNetworkGateway] = useState('');

  // Fetch networks
  const {
    data: networksData,
    isLoading,
    error,
  } = useQuery<{ networks: Network[]; total: number }>({
    queryKey: ['networks'],
    queryFn: async () => {
      const response = await api.get<{ networks: Network[]; total: number }>('/networks');
      return response.data;
    },
  });

  const networks = networksData?.networks ?? [];

  // Create network mutation
  const createNetworkMutation = useMutation({
    mutationFn: async (request: CreateNetworkRequest) => {
      const response = await api.post('/networks', request);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['networks'] });
      toast.success('Network created successfully');
      setCreateDialogOpen(false);
      resetCreateForm();
    },
    onError: (error: Error) => {
      toast.error(`Failed to create network: ${error.message}`);
    },
  });

  // Remove network mutation
  const removeNetworkMutation = useMutation({
    mutationFn: async (networkId: string) => {
      const response = await api.delete(`/networks/${networkId}`);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['networks'] });
      toast.success('Network removed successfully');
    },
    onError: (error: Error) => {
      toast.error(`Failed to remove network: ${error.message}`);
    },
  });

  // Prune networks mutation
  const pruneNetworksMutation = useMutation({
    mutationFn: async () => {
      const response = await api.post('/networks/prune');
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['networks'] });
      toast.success('Unused networks pruned successfully');
    },
    onError: (error: Error) => {
      toast.error(`Failed to prune networks: ${error.message}`);
    },
  });

  // Filter networks based on search query
  const filteredNetworks = useMemo(() => {
    if (!searchQuery.trim()) return networks;
    const query = searchQuery.toLowerCase();
    return networks.filter((network) => {
      return (
        network.name.toLowerCase().includes(query) ||
        network.driver.toLowerCase().includes(query) ||
        network.scope.toLowerCase().includes(query)
      );
    });
  }, [networks, searchQuery]);

  const resetCreateForm = () => {
    setNewNetworkName('');
    setNewNetworkDriver('bridge');
    setNewNetworkSubnet('');
    setNewNetworkGateway('');
  };

  const handleCreateNetwork = () => {
    if (!newNetworkName.trim()) {
      toast.error('Please enter a network name');
      return;
    }

    const request: CreateNetworkRequest = {
      name: newNetworkName,
      driver: newNetworkDriver,
    };

    // Add IPAM config if subnet is provided
    if (newNetworkSubnet.trim()) {
      request.ipam = {
        config: [
          {
            subnet: newNetworkSubnet,
            gateway: newNetworkGateway || '',
          },
        ],
      };
    }

    createNetworkMutation.mutate(request);
  };

  const handleInspectNetwork = (network: Network) => {
    setSelectedNetwork(network);
    setInspectDialogOpen(true);
  };

  const getConnectedContainersCount = (network: Network): number => {
    return network.containers ? Object.keys(network.containers).length : 0;
  };

  const getSubnet = (network: Network): string => {
    if (network.ipam?.config && network.ipam.config.length > 0) {
      return network.ipam.config[0].subnet || '-';
    }
    return '-';
  };

  const getGateway = (network: Network): string => {
    if (network.ipam?.config && network.ipam.config.length > 0) {
      return network.ipam.config[0].gateway || '-';
    }
    return '-';
  };

  const getDriverBadgeVariant = (driver: string): 'default' | 'secondary' | 'outline' => {
    switch (driver) {
      case 'bridge':
        return 'default';
      case 'host':
        return 'secondary';
      default:
        return 'outline';
    }
  };

  const getScopeBadgeVariant = (scope: string): 'default' | 'secondary' | 'outline' => {
    switch (scope) {
      case 'local':
        return 'secondary';
      case 'swarm':
        return 'default';
      default:
        return 'outline';
    }
  };

  // Loading state
  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Networks" description="Manage Docker networks" />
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
        <PageHeader title="Networks" description="Manage Docker networks" />
        <Card>
          <CardContent className="py-10">
            <div className="text-center text-muted-foreground">
              <p>Failed to load networks</p>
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
        title="Networks"
        description="Manage Docker networks"
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => pruneNetworksMutation.mutate()}
              disabled={pruneNetworksMutation.isPending}
            >
              {pruneNetworksMutation.isPending ? (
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
                  Create Network
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Create Network</DialogTitle>
                  <DialogDescription>
                    Create a new Docker network for container communication
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor="networkName">Name</Label>
                    <Input
                      id="networkName"
                      placeholder="e.g., my-network"
                      value={newNetworkName}
                      onChange={(e) => setNewNetworkName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="networkDriver">Driver</Label>
                    <Select
                      value={newNetworkDriver}
                      onValueChange={setNewNetworkDriver}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select a driver" />
                      </SelectTrigger>
                      <SelectContent>
                        {NETWORK_DRIVERS.map((driver) => (
                          <SelectItem key={driver.value} value={driver.value}>
                            {driver.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="networkSubnet">Subnet (optional)</Label>
                    <Input
                      id="networkSubnet"
                      placeholder="e.g., 172.28.0.0/16"
                      value={newNetworkSubnet}
                      onChange={(e) => setNewNetworkSubnet(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="networkGateway">Gateway (optional)</Label>
                    <Input
                      id="networkGateway"
                      placeholder="e.g., 172.28.0.1"
                      value={newNetworkGateway}
                      onChange={(e) => setNewNetworkGateway(e.target.value)}
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setCreateDialogOpen(false);
                      resetCreateForm();
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={handleCreateNetwork}
                    disabled={createNetworkMutation.isPending}
                  >
                    {createNetworkMutation.isPending ? (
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
            placeholder="Search networks..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
      </div>

      {/* Empty State */}
      {filteredNetworks.length === 0 ? (
        <Card>
          <CardContent className="py-10">
            <div className="flex flex-col items-center justify-center text-center">
              <NetworkIcon className="h-12 w-12 text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold">No networks found</h3>
              <p className="text-sm text-muted-foreground mt-1">
                {searchQuery
                  ? 'Try adjusting your search query'
                  : 'Create a network to get started'}
              </p>
              {!searchQuery && (
                <Button
                  className="mt-4"
                  onClick={() => setCreateDialogOpen(true)}
                >
                  <Plus className="h-4 w-4" />
                  Create Network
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
                    Scope
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                    Subnet
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                    Gateway
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                    Containers
                  </th>
                  <th className="px-4 py-3 text-right text-sm font-medium text-muted-foreground">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredNetworks.map((network) => {
                  const containersCount = getConnectedContainersCount(network);
                  return (
                    <tr key={network.id} className="border-b last:border-0">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <NetworkIcon className="h-4 w-4 text-muted-foreground" />
                          <span className="font-medium">{network.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={getDriverBadgeVariant(network.driver)}>
                          {network.driver}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={getScopeBadgeVariant(network.scope)}>
                          {network.scope}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {getSubnet(network)}
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {getGateway(network)}
                      </td>
                      <td className="px-4 py-3">
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <div className="flex items-center gap-2">
                                <Server className="h-4 w-4 text-muted-foreground" />
                                <span
                                  className={cn(
                                    'text-sm',
                                    containersCount > 0
                                      ? 'text-foreground'
                                      : 'text-muted-foreground'
                                  )}
                                >
                                  {containersCount}
                                </span>
                              </div>
                            </TooltipTrigger>
                            <TooltipContent>
                              {containersCount === 0
                                ? 'No connected containers'
                                : `${containersCount} connected container${containersCount > 1 ? 's' : ''}`}
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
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
                              onClick={() => handleInspectNetwork(network)}
                            >
                              <Eye className="h-4 w-4 mr-2" />
                              Inspect
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => removeNetworkMutation.mutate(network.id)}
                              className="text-destructive"
                              disabled={
                                network.name === 'bridge' ||
                                network.name === 'host' ||
                                network.name === 'none'
                              }
                            >
                              <Trash2 className="h-4 w-4 mr-2" />
                              Remove
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Inspect Dialog */}
      <Dialog open={inspectDialogOpen} onOpenChange={setInspectDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <NetworkIcon className="h-5 w-5" />
              {selectedNetwork?.name}
            </DialogTitle>
            <DialogDescription>
              Network details and configuration
            </DialogDescription>
          </DialogHeader>
          {selectedNetwork && (
            <div className="space-y-6 py-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-muted-foreground">ID</Label>
                  <p className="text-sm font-mono break-all">{selectedNetwork.id}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Driver</Label>
                  <p className="text-sm">{selectedNetwork.driver}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Scope</Label>
                  <p className="text-sm">{selectedNetwork.scope}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Internal</Label>
                  <p className="text-sm">{selectedNetwork.internal ? 'Yes' : 'No'}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Attachable</Label>
                  <p className="text-sm">{selectedNetwork.attachable ? 'Yes' : 'No'}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">IPv6 Enabled</Label>
                  <p className="text-sm">{selectedNetwork.enableIPv6 ? 'Yes' : 'No'}</p>
                </div>
              </div>

              {selectedNetwork.ipam?.config && selectedNetwork.ipam.config.length > 0 && (
                <div>
                  <Label className="text-muted-foreground mb-2 block">IPAM Configuration</Label>
                  <div className="space-y-2">
                    {selectedNetwork.ipam.config.map((config, index) => (
                      <div key={index} className="bg-muted/50 p-3 rounded-lg">
                        <div className="grid grid-cols-2 gap-2 text-sm">
                          <div>
                            <span className="text-muted-foreground">Subnet:</span>{' '}
                            {config.subnet || '-'}
                          </div>
                          <div>
                            <span className="text-muted-foreground">Gateway:</span>{' '}
                            {config.gateway || '-'}
                          </div>
                          {config.ipRange && (
                            <div className="col-span-2">
                              <span className="text-muted-foreground">IP Range:</span>{' '}
                              {config.ipRange}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedNetwork.containers && Object.keys(selectedNetwork.containers).length > 0 && (
                <div>
                  <Label className="text-muted-foreground mb-2 block">Connected Containers</Label>
                  <div className="space-y-2">
                    {Object.entries(selectedNetwork.containers).map(([containerId, container]) => (
                      <div key={containerId} className="bg-muted/50 p-3 rounded-lg">
                        <div className="flex items-center gap-2 mb-2">
                          <Server className="h-4 w-4 text-muted-foreground" />
                          <span className="font-medium">{container.name}</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-sm text-muted-foreground">
                          <div>IPv4: {container.ipv4Address || '-'}</div>
                          {container.ipv6Address && (
                            <div>IPv6: {container.ipv6Address}</div>
                          )}
                          <div>MAC: {container.macAddress || '-'}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedNetwork.labels && Object.keys(selectedNetwork.labels).length > 0 && (
                <div>
                  <Label className="text-muted-foreground mb-2 block">Labels</Label>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(selectedNetwork.labels).map(([key, value]) => (
                      <Badge key={key} variant="outline">
                        {key}: {value}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setInspectDialogOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
