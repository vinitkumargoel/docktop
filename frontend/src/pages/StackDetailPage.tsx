import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Play,
  Square,
  Trash2,
  Save,
  RefreshCw,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  Loader2,
} from 'lucide-react';

import { PageHeader } from '@/components/layout';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Badge,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Skeleton,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui';
import { apiHelpers } from '@/services/api';
import { cn, formatRelativeTime } from '@/lib/utils';
import type {
  Stack,
  StackStatus,
  StackService,
  UpdateStackRequest,
  ContainerStatus,
  ApiResponse,
} from '@/types';

// Status badge styling
const getStackStatusBadgeVariant = (
  status: StackStatus
): 'default' | 'secondary' | 'destructive' | 'outline' => {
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

const getServiceStatusColor = (status: ContainerStatus): string => {
  switch (status) {
    case 'running':
      return 'bg-green-500';
    case 'paused':
      return 'bg-yellow-500';
    case 'restarting':
      return 'bg-blue-500';
    case 'exited':
    case 'dead':
      return 'bg-red-500';
    default:
      return 'bg-gray-500';
  }
};

export function StackDetailPage() {
  const { stackId } = useParams<{ stackId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // State
  const [activeTab, setActiveTab] = useState('services');
  const [composeContent, setComposeContent] = useState('');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  // Fetch stack details
  const {
    data: stackData,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['stack', stackId],
    queryFn: () => apiHelpers.get<ApiResponse<Stack>>(`/stacks/${stackId}`),
    enabled: !!stackId,
  });

  const stack = stackData?.data;

  // Initialize compose content when stack loads
  if (stack && !composeContent && stack.composeFile) {
    setComposeContent(stack.composeFile);
  }

  // Mutations
  const startStackMutation = useMutation({
    mutationFn: () =>
      apiHelpers.post<ApiResponse<Stack>>(`/stacks/${stackId}/start`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stack', stackId] });
    },
  });

  const stopStackMutation = useMutation({
    mutationFn: () =>
      apiHelpers.post<ApiResponse<Stack>>(`/stacks/${stackId}/stop`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stack', stackId] });
    },
  });

  const updateStackMutation = useMutation({
    mutationFn: (data: UpdateStackRequest) =>
      apiHelpers.put<ApiResponse<Stack>>(`/stacks/${stackId}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stack', stackId] });
      setHasUnsavedChanges(false);
    },
  });

  const redeployStackMutation = useMutation({
    mutationFn: () =>
      apiHelpers.post<ApiResponse<Stack>>(`/stacks/${stackId}/redeploy`, {
        composeFile: composeContent,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stack', stackId] });
      setHasUnsavedChanges(false);
    },
  });

  const deleteStackMutation = useMutation({
    mutationFn: () =>
      apiHelpers.delete<ApiResponse<void>>(`/stacks/${stackId}`),
    onSuccess: () => {
      navigate('/stacks');
    },
  });

  const handleComposeChange = (value: string) => {
    setComposeContent(value);
    setHasUnsavedChanges(value !== stack?.composeFile);
  };

  const handleSave = () => {
    updateStackMutation.mutate({ composeFile: composeContent });
  };

  const handleSaveAndRedeploy = () => {
    redeployStackMutation.mutate();
  };

  // Loading state
  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Skeleton className="h-10 w-10" />
          <div className="space-y-2">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-4 w-32" />
          </div>
        </div>
        <Skeleton className="h-[400px] w-full" />
      </div>
    );
  }

  // Error state
  if (error || !stack) {
    return (
      <div className="space-y-6">
        <Button variant="ghost" onClick={() => navigate('/stacks')}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Stacks
        </Button>
        <Card className="border-destructive">
          <CardContent className="flex items-center gap-3 pt-6">
            <AlertCircle className="h-5 w-5 text-destructive" />
            <p className="text-destructive">
              Failed to load stack. The stack may have been deleted or you don't
              have permission to view it.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate('/stacks')}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <PageHeader
          title={stack.name}
          description={`Created ${formatRelativeTime(stack.createdAt)}`}
          actions={
            <div className="flex items-center gap-2">
              <Badge
                variant={getStackStatusBadgeVariant(stack.status)}
                className="flex items-center gap-1.5"
              >
                <span
                  className={cn(
                    'h-2 w-2 rounded-full',
                    stack.status === 'running'
                      ? 'bg-green-500'
                      : stack.status === 'partial'
                      ? 'bg-yellow-500'
                      : stack.status === 'error'
                      ? 'bg-red-500'
                      : 'bg-gray-500'
                  )}
                />
                {stack.status}
              </Badge>

              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => startStackMutation.mutate()}
                      disabled={
                        stack.status === 'running' ||
                        startStackMutation.isPending
                      }
                    >
                      {startStackMutation.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Play className="h-4 w-4" />
                      )}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Start Stack</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => stopStackMutation.mutate()}
                      disabled={
                        stack.status === 'stopped' || stopStackMutation.isPending
                      }
                    >
                      {stopStackMutation.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Square className="h-4 w-4" />
                      )}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Stop Stack</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="outline"
                      size="icon"
                      className="text-destructive hover:bg-destructive hover:text-destructive-foreground"
                      onClick={() => setIsDeleteDialogOpen(true)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Remove Stack</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          }
        />
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="services">Services</TabsTrigger>
          <TabsTrigger value="compose">Compose</TabsTrigger>
        </TabsList>

        {/* Services Tab */}
        <TabsContent value="services" className="space-y-4">
          {stack.services.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <AlertCircle className="h-12 w-12 text-muted-foreground/50" />
                <p className="mt-4 text-muted-foreground">
                  No services found in this stack.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {stack.services.map((service: StackService) => (
                <Card key={service.name}>
                  <CardHeader className="py-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span
                          className={cn(
                            'h-3 w-3 rounded-full',
                            getServiceStatusColor(service.status)
                          )}
                        />
                        <CardTitle className="text-base">
                          {service.name}
                        </CardTitle>
                      </div>
                      <Badge variant="outline">{service.status}</Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="py-3 border-t">
                    <div className="grid gap-4 md:grid-cols-3">
                      <div>
                        <p className="text-sm font-medium text-muted-foreground">
                          Image
                        </p>
                        <p className="text-sm font-mono">{service.image}</p>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-muted-foreground">
                          Replicas
                        </p>
                        <p className="text-sm">
                          {service.runningReplicas}/{service.replicas} running
                        </p>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-muted-foreground">
                          Ports
                        </p>
                        <p className="text-sm">
                          {service.ports.length > 0
                            ? service.ports
                                .map(
                                  (p) =>
                                    `${p.publicPort || p.privatePort}:${
                                      p.privatePort
                                    }`
                                )
                                .join(', ')
                            : 'None'}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Compose Tab */}
        <TabsContent value="compose" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">docker-compose.yml</CardTitle>
                <div className="flex items-center gap-2">
                  {hasUnsavedChanges && (
                    <Badge variant="secondary">Unsaved changes</Badge>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleSave}
                    disabled={!hasUnsavedChanges || updateStackMutation.isPending}
                  >
                    {updateStackMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    ) : (
                      <Save className="h-4 w-4 mr-2" />
                    )}
                    Save
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleSaveAndRedeploy}
                    disabled={redeployStackMutation.isPending}
                  >
                    {redeployStackMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    ) : (
                      <RefreshCw className="h-4 w-4 mr-2" />
                    )}
                    Save & Redeploy
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="relative">
                <pre className="absolute inset-0 pointer-events-none overflow-hidden rounded-md border bg-muted/30 p-4">
                  <code className="text-sm text-muted-foreground font-mono whitespace-pre">
                    {composeContent}
                  </code>
                </pre>
                <textarea
                  className={cn(
                    'min-h-[500px] w-full rounded-md border bg-transparent px-4 py-4 text-sm font-mono',
                    'placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    'resize-y relative z-10 text-transparent caret-foreground'
                  )}
                  value={composeContent}
                  onChange={(e) => handleComposeChange(e.target.value)}
                  spellCheck={false}
                />
              </div>
            </CardContent>
          </Card>

          {updateStackMutation.isSuccess && (
            <div className="flex items-center gap-2 text-sm text-green-600">
              <CheckCircle2 className="h-4 w-4" />
              Changes saved successfully
            </div>
          )}

          {redeployStackMutation.isSuccess && (
            <div className="flex items-center gap-2 text-sm text-green-600">
              <CheckCircle2 className="h-4 w-4" />
              Stack redeployed successfully
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Delete Confirmation Dialog */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Stack</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete the stack "{stack.name}"? This
              will stop and remove all containers in this stack. This action
              cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsDeleteDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => deleteStackMutation.mutate()}
              disabled={deleteStackMutation.isPending}
            >
              {deleteStackMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Deleting...
                </>
              ) : (
                'Delete Stack'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default StackDetailPage;
