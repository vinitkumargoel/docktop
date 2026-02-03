import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Search,
  Download,
  Trash2,
  Play,
  Tag,
  LayoutGrid,
  List,
  Loader2,
  HardDrive,
  MoreHorizontal,
  Eraser,
  Package,
} from 'lucide-react';

import { PageHeader } from '@/components/layout';
import {
  Button,
  Input,
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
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
  Progress,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui';
import { api } from '@/services/api';
import { formatBytes, formatRelativeTime, truncateId } from '@/lib/utils';
import type { Image, PullImageRequest } from '@/types';

type ViewMode = 'table' | 'grid';

interface PullProgress {
  status: string;
  progress?: number;
  id?: string;
}

export default function ImagesPage() {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [pullDialogOpen, setPullDialogOpen] = useState(false);
  const [pullImageName, setPullImageName] = useState('');
  const [pullImageTag, setPullImageTag] = useState('latest');
  const [isPulling, setIsPulling] = useState(false);
  const [pullProgress, setPullProgress] = useState<PullProgress | null>(null);

  // Fetch images
  const {
    data: imagesData,
    isLoading,
    error,
  } = useQuery<{ images: Image[]; total: number }>({
    queryKey: ['images'],
    queryFn: async () => {
      const response = await api.get<{ images: Image[]; total: number }>('/images');
      return response.data;
    },
  });

  const images = imagesData?.images ?? [];

  // Pull image mutation
  const pullImageMutation = useMutation({
    mutationFn: async (request: PullImageRequest) => {
      setIsPulling(true);
      setPullProgress({ status: 'Pulling image...' });
      const response = await api.post('/images/pull', request);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['images'] });
      toast.success('Image pulled successfully');
      setPullDialogOpen(false);
      setPullImageName('');
      setPullImageTag('latest');
      setIsPulling(false);
      setPullProgress(null);
    },
    onError: (error: Error) => {
      toast.error(`Failed to pull image: ${error.message}`);
      setIsPulling(false);
      setPullProgress(null);
    },
  });

  // Remove image mutation
  const removeImageMutation = useMutation({
    mutationFn: async (imageId: string) => {
      const response = await api.delete(`/images/${imageId}`);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['images'] });
      toast.success('Image removed successfully');
    },
    onError: (error: Error) => {
      toast.error(`Failed to remove image: ${error.message}`);
    },
  });

  // Prune images mutation
  const pruneImagesMutation = useMutation({
    mutationFn: async () => {
      const response = await api.post('/images/prune');
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['images'] });
      toast.success('Unused images pruned successfully');
    },
    onError: (error: Error) => {
      toast.error(`Failed to prune images: ${error.message}`);
    },
  });

  // Filter images based on search query
  const filteredImages = useMemo(() => {
    if (!searchQuery.trim()) return images;
    const query = searchQuery.toLowerCase();
    return images.filter((image) => {
      const tags = image.repoTags?.join(' ').toLowerCase() || '';
      const id = image.id.toLowerCase();
      return tags.includes(query) || id.includes(query);
    });
  }, [images, searchQuery]);

  const handlePullImage = () => {
    if (!pullImageName.trim()) {
      toast.error('Please enter an image name');
      return;
    }
    pullImageMutation.mutate({
      image: pullImageName,
      tag: pullImageTag || 'latest',
    });
  };

  const handleRunAsContainer = (image: Image) => {
    const tag = image.repoTags?.[0] || image.id;
    toast.info(`Run container from ${tag} - Feature coming soon`);
  };

  const handleTagImage = (image: Image) => {
    const tag = image.repoTags?.[0] || image.id;
    toast.info(`Tag image ${tag} - Feature coming soon`);
  };

  const getImageName = (image: Image): string => {
    if (image.repoTags && image.repoTags.length > 0 && image.repoTags[0] !== '<none>:<none>') {
      return image.repoTags[0];
    }
    return truncateId(image.id.replace('sha256:', ''));
  };

  const getImageTags = (image: Image): string[] => {
    if (!image.repoTags || image.repoTags.length === 0) return [];
    return image.repoTags.filter((tag) => tag !== '<none>:<none>');
  };

  // Loading state
  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Images" description="Manage Docker images" />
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
        <PageHeader title="Images" description="Manage Docker images" />
        <Card>
          <CardContent className="py-10">
            <div className="text-center text-muted-foreground">
              <p>Failed to load images</p>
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
        title="Images"
        description="Manage Docker images"
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => pruneImagesMutation.mutate()}
              disabled={pruneImagesMutation.isPending}
            >
              {pruneImagesMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Eraser className="h-4 w-4" />
              )}
              Prune
            </Button>
            <Dialog open={pullDialogOpen} onOpenChange={setPullDialogOpen}>
              <DialogTrigger asChild>
                <Button>
                  <Download className="h-4 w-4" />
                  Pull Image
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Pull Image</DialogTitle>
                  <DialogDescription>
                    Pull a Docker image from a registry
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor="imageName">Image Name</Label>
                    <Input
                      id="imageName"
                      placeholder="e.g., nginx, redis, postgres"
                      value={pullImageName}
                      onChange={(e) => setPullImageName(e.target.value)}
                      disabled={isPulling}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="imageTag">Tag</Label>
                    <Input
                      id="imageTag"
                      placeholder="latest"
                      value={pullImageTag}
                      onChange={(e) => setPullImageTag(e.target.value)}
                      disabled={isPulling}
                    />
                  </div>
                  {isPulling && pullProgress && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>{pullProgress.status}</span>
                      </div>
                      {pullProgress.progress !== undefined && (
                        <Progress value={pullProgress.progress} />
                      )}
                    </div>
                  )}
                </div>
                <DialogFooter>
                  <Button
                    variant="outline"
                    onClick={() => setPullDialogOpen(false)}
                    disabled={isPulling}
                  >
                    Cancel
                  </Button>
                  <Button onClick={handlePullImage} disabled={isPulling}>
                    {isPulling ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Pulling...
                      </>
                    ) : (
                      <>
                        <Download className="h-4 w-4" />
                        Pull
                      </>
                    )}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        }
      />

      {/* Search and View Toggle */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search images..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
        <div className="flex items-center gap-2">
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant={viewMode === 'table' ? 'default' : 'outline'}
                  size="icon"
                  onClick={() => setViewMode('table')}
                >
                  <List className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Table View</TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant={viewMode === 'grid' ? 'default' : 'outline'}
                  size="icon"
                  onClick={() => setViewMode('grid')}
                >
                  <LayoutGrid className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Grid View</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      </div>

      {/* Empty State */}
      {filteredImages.length === 0 ? (
        <Card>
          <CardContent className="py-10">
            <div className="flex flex-col items-center justify-center text-center">
              <Package className="h-12 w-12 text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold">No images found</h3>
              <p className="text-sm text-muted-foreground mt-1">
                {searchQuery
                  ? 'Try adjusting your search query'
                  : 'Pull an image to get started'}
              </p>
              {!searchQuery && (
                <Button
                  className="mt-4"
                  onClick={() => setPullDialogOpen(true)}
                >
                  <Download className="h-4 w-4" />
                  Pull Image
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      ) : viewMode === 'table' ? (
        /* Table View */
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                    Repository:Tag
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                    Size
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
                {filteredImages.map((image) => {
                  const tags = getImageTags(image);
                  return (
                    <tr key={image.id} className="border-b last:border-0">
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{getImageName(image)}</span>
                          {tags.length > 1 &&
                            tags.slice(1).map((tag) => (
                              <Badge key={tag} variant="secondary">
                                {tag}
                              </Badge>
                            ))}
                        </div>
                        <div className="text-xs text-muted-foreground mt-1">
                          {truncateId(image.id.replace('sha256:', ''))}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 text-sm">
                          <HardDrive className="h-4 w-4 text-muted-foreground" />
                          {formatBytes(image.size)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {formatRelativeTime(image.created)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => handleRunAsContainer(image)}>
                              <Play className="h-4 w-4 mr-2" />
                              Run as Container
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleTagImage(image)}>
                              <Tag className="h-4 w-4 mr-2" />
                              Tag
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => removeImageMutation.mutate(image.id)}
                              className="text-destructive"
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
      ) : (
        /* Grid View */
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredImages.map((image) => {
            const tags = getImageTags(image);
            return (
              <Card key={image.id} className="group">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between">
                    <div className="space-y-1">
                      <CardTitle className="text-base font-medium">
                        {getImageName(image)}
                      </CardTitle>
                      <p className="text-xs text-muted-foreground">
                        {truncateId(image.id.replace('sha256:', ''))}
                      </p>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => handleRunAsContainer(image)}>
                          <Play className="h-4 w-4 mr-2" />
                          Run as Container
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleTagImage(image)}>
                          <Tag className="h-4 w-4 mr-2" />
                          Tag
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => removeImageMutation.mutate(image.id)}
                          className="text-destructive"
                        >
                          <Trash2 className="h-4 w-4 mr-2" />
                          Remove
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {tags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {tags.map((tag) => (
                        <Badge key={tag} variant="secondary" className="text-xs">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <HardDrive className="h-4 w-4" />
                      {formatBytes(image.size)}
                    </div>
                    <span className="text-muted-foreground">
                      {formatRelativeTime(image.created)}
                    </span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
