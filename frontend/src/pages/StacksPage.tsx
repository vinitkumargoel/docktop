import { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Play,
  Square,
  Pencil,
  Trash2,
  Plus,
  Layers,
  Upload,
  AlertCircle,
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
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui';
import { apiHelpers } from '@/services/api';
import { formatRelativeTime, cn } from '@/lib/utils';
import type { Stack, StackStatus, CreateStackRequest, ApiResponse } from '@/types';

// Status badge styling
const getStatusBadgeVariant = (status: StackStatus): 'default' | 'secondary' | 'destructive' | 'outline' => {
  switch (status) {
    case 'running':
      return 'default';
    case 'partial':
      return 'secondary';
    case 'stopped':
      return 'outline';
    case 'error':
      return 'destructive';
    default:
      return 'outline';
  }
};

const getStatusColor = (status: StackStatus): string => {
  switch (status) {
    case 'running':
      return 'bg-green-500';
    case 'partial':
      return 'bg-yellow-500';
    case 'stopped':
      return 'bg-gray-500';
    case 'error':
      return 'bg-red-500';
    default:
      return 'bg-gray-500';
  }
};

export function StacksPage() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Modal states
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [stackToDelete, setStackToDelete] = useState<Stack | null>(null);

  // Form state
  const [formData, setFormData] = useState<CreateStackRequest>({
    name: '',
    composeFile: '',
  });
  const [description, setDescription] = useState('');

  // Fetch stacks
  const {
    data: stacksData,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['stacks'],
    queryFn: () => apiHelpers.get<ApiResponse<Stack[]>>('/stacks'),
  });

  const stacks = stacksData?.data ?? [];

  // Mutations
  const createStackMutation = useMutation({
    mutationFn: (data: CreateStackRequest) =>
      apiHelpers.post<ApiResponse<Stack>>('/stacks', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stacks'] });
      setIsCreateModalOpen(false);
      resetForm();
    },
  });

  const startStackMutation = useMutation({
    mutationFn: (stackId: string) =>
      apiHelpers.post<ApiResponse<Stack>>(`/stacks/${stackId}/start`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stacks'] });
    },
  });

  const stopStackMutation = useMutation({
    mutationFn: (stackId: string) =>
      apiHelpers.post<ApiResponse<Stack>>(`/stacks/${stackId}/stop`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stacks'] });
    },
  });

  const deleteStackMutation = useMutation({
    mutationFn: (stackId: string) =>
      apiHelpers.delete<ApiResponse<void>>(`/stacks/${stackId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stacks'] });
      setIsDeleteDialogOpen(false);
      setStackToDelete(null);
    },
  });

  const resetForm = () => {
    setFormData({ name: '', composeFile: '' });
    setDescription('');
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const content = e.target?.result as string;
        setFormData((prev) => ({ ...prev, composeFile: content }));
      };
      reader.readAsText(file);
    }
  };

  const handleCreateStack = () => {
    if (!formData.name || !formData.composeFile) return;
    createStackMutation.mutate(formData);
  };

  const handleDeleteConfirm = () => {
    if (stackToDelete) {
      deleteStackMutation.mutate(stackToDelete.id);
    }
  };

  const getContainerCount = (stack: Stack): number => {
    return stack.services?.reduce((acc, service) => acc + service.replicas, 0) ?? 0;
  };

  const getRunningContainerCount = (stack: Stack): number => {
    return stack.services?.reduce((acc, service) => acc + service.runningReplicas, 0) ?? 0;
  };

  // Loading skeleton
  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Stacks"
          description="Manage your Docker Compose stacks"
          actions={<Skeleton className="h-10 w-32" />}
        />
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <CardHeader>
                <Skeleton className="h-6 w-32" />
                <Skeleton className="h-4 w-20" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-4 w-full" />
              </CardContent>
              <CardFooter>
                <Skeleton className="h-9 w-full" />
              </CardFooter>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Stacks"
          description="Manage your Docker Compose stacks"
        />
        <Card className="border-destructive">
          <CardContent className="flex items-center gap-3 pt-6">
            <AlertCircle className="h-5 w-5 text-destructive" />
            <p className="text-destructive">
              Failed to load stacks. Please try again later.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stacks"
        description="Manage your Docker Compose stacks"
        actions={
          <Button onClick={() => setIsCreateModalOpen(true)}>
            <Plus className="h-4 w-4" />
            Create Stack
          </Button>
        }
      />

      {/* Empty State */}
      {stacks.length === 0 ? (
        <Card className="flex flex-col items-center justify-center py-16">
          <Layers className="h-16 w-16 text-muted-foreground/50" />
          <h3 className="mt-4 text-lg font-semibold">No stacks found</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            Get started by creating your first Docker Compose stack.
          </p>
          <Button className="mt-6" onClick={() => setIsCreateModalOpen(true)}>
            <Plus className="h-4 w-4" />
            Create Stack
          </Button>
        </Card>
      ) : (
        /* Stacks Grid */
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {stacks.map((stack) => (
            <Card key={stack.id} className="flex flex-col">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <CardTitle className="text-lg">{stack.name}</CardTitle>
                  <Badge
                    variant={getStatusBadgeVariant(stack.status)}
                    className="flex items-center gap-1.5"
                  >
                    <span
                      className={cn(
                        'h-2 w-2 rounded-full',
                        getStatusColor(stack.status)
                      )}
                    />
                    {stack.status}
                  </Badge>
                </div>
                <CardDescription className="text-xs">
                  Created {formatRelativeTime(stack.createdAt)}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex-1">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Layers className="h-4 w-4" />
                  <span>
                    {getRunningContainerCount(stack)}/{getContainerCount(stack)} containers running
                  </span>
                </div>
              </CardContent>
              <CardFooter className="gap-2 border-t pt-4">
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => startStackMutation.mutate(stack.id)}
                        disabled={
                          stack.status === 'running' ||
                          startStackMutation.isPending
                        }
                      >
                        <Play className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Start</TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => stopStackMutation.mutate(stack.id)}
                        disabled={
                          stack.status === 'stopped' ||
                          stopStackMutation.isPending
                        }
                      >
                        <Square className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Stop</TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => (window.location.href = `/stacks/${stack.id}`)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Edit</TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="outline"
                        size="icon"
                        className="text-destructive hover:bg-destructive hover:text-destructive-foreground"
                        onClick={() => {
                          setStackToDelete(stack);
                          setIsDeleteDialogOpen(true);
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Remove</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      {/* Create Stack Modal */}
      <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create Stack</DialogTitle>
            <DialogDescription>
              Create a new Docker Compose stack from a compose file.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="name">Stack Name</Label>
              <Input
                id="name"
                placeholder="my-stack"
                value={formData.name}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, name: e.target.value }))
                }
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description (optional)</Label>
              <Input
                id="description"
                placeholder="A brief description of this stack"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="composeFile">Docker Compose File</Label>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-4 w-4 mr-2" />
                  Upload File
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".yml,.yaml"
                  className="hidden"
                  onChange={handleFileUpload}
                />
              </div>
              <textarea
                id="composeFile"
                className={cn(
                  'flex min-h-[300px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background',
                  'placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                  'disabled:cursor-not-allowed disabled:opacity-50',
                  'font-mono'
                )}
                placeholder={`version: '3.8'
services:
  web:
    image: nginx:latest
    ports:
      - "80:80"
`}
                value={formData.composeFile}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    composeFile: e.target.value,
                  }))
                }
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setIsCreateModalOpen(false);
                resetForm();
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={handleCreateStack}
              disabled={
                !formData.name ||
                !formData.composeFile ||
                createStackMutation.isPending
              }
            >
              {createStackMutation.isPending ? 'Creating...' : 'Create Stack'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Stack</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete the stack "{stackToDelete?.name}"?
              This will stop and remove all containers in this stack.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setIsDeleteDialogOpen(false);
                setStackToDelete(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteConfirm}
              disabled={deleteStackMutation.isPending}
            >
              {deleteStackMutation.isPending ? 'Deleting...' : 'Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default StacksPage;
