import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import { useThemeStore } from '@/stores/theme';
import { useAuthStore } from '@/stores/auth';
import { api } from '@/services/api';
import { Settings as SettingsIcon, User, Bell, Shield, Palette, Save, RefreshCw } from 'lucide-react';
import type { Settings as SettingsType } from '@/types';

export default function Settings() {
  const queryClient = useQueryClient();
  const { theme, setTheme } = useThemeStore();
  const { user } = useAuthStore();
  
  const [dockerHost, setDockerHost] = useState('unix:///var/run/docker.sock');
  const [refreshInterval, setRefreshInterval] = useState('30');
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [containerEvents, setContainerEvents] = useState(true);
  const [systemAlerts, setSystemAlerts] = useState(true);
  const [sessionTimeout, setSessionTimeout] = useState('60');

  // Fetch settings
  const { data: settings, isLoading } = useQuery({
    queryKey: ['settings'],
    queryFn: async () => {
      try {
        const response = await api.get<SettingsType>('/system/settings');
        return response.data;
      } catch {
        // Return default settings if endpoint doesn't exist yet
        return null;
      }
    },
  });

  // Save settings mutation
  const saveSettingsMutation = useMutation({
    mutationFn: async (newSettings: Partial<SettingsType>) => {
      const response = await api.put('/system/settings', newSettings);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      toast.success('Settings saved', {
        description: 'Your settings have been updated successfully.',
      });
    },
    onError: () => {
      toast.error('Error', {
        description: 'Failed to save settings. Please try again.',
      });
    },
  });

  const handleSaveSettings = () => {
    saveSettingsMutation.mutate({
      dockerHost,
      refreshInterval: parseInt(refreshInterval),
      theme,
      notifications: {
        enabled: notificationsEnabled,
        containerEvents,
        systemAlerts,
      },
      security: {
        sessionTimeout: parseInt(sessionTimeout),
        requireMfa: false,
      },
    });
  };

  return (
    <MainLayout>
      <div className="flex flex-col gap-6 p-6">
        <PageHeader
          title="Settings"
          description="Manage your Docktop preferences"
        />

        <Tabs defaultValue="general" className="w-full">
          <TabsList className="grid w-full grid-cols-4 lg:w-[400px]">
            <TabsTrigger value="general">General</TabsTrigger>
            <TabsTrigger value="appearance">Appearance</TabsTrigger>
            <TabsTrigger value="notifications">Notifications</TabsTrigger>
            <TabsTrigger value="security">Security</TabsTrigger>
          </TabsList>

          {/* General Settings */}
          <TabsContent value="general" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <SettingsIcon className="h-5 w-5" />
                  General Settings
                </CardTitle>
                <CardDescription>
                  Configure general Docker connection and refresh settings
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="dockerHost">Docker Host</Label>
                  <Input
                    id="dockerHost"
                    value={dockerHost}
                    onChange={(e) => setDockerHost(e.target.value)}
                    placeholder="unix:///var/run/docker.sock"
                  />
                  <p className="text-sm text-muted-foreground">
                    The Docker socket or TCP endpoint to connect to
                  </p>
                </div>

                <Separator />

                <div className="space-y-2">
                  <Label htmlFor="refreshInterval">Auto-refresh Interval (seconds)</Label>
                  <Select value={refreshInterval} onValueChange={setRefreshInterval}>
                    <SelectTrigger className="w-[200px]">
                      <SelectValue placeholder="Select interval" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="10">10 seconds</SelectItem>
                      <SelectItem value="30">30 seconds</SelectItem>
                      <SelectItem value="60">1 minute</SelectItem>
                      <SelectItem value="300">5 minutes</SelectItem>
                      <SelectItem value="0">Disabled</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-sm text-muted-foreground">
                    How often to automatically refresh container and system data
                  </p>
                </div>

                <Separator />

                <Button onClick={handleSaveSettings} disabled={saveSettingsMutation.isPending}>
                  <Save className="mr-2 h-4 w-4" />
                  {saveSettingsMutation.isPending ? 'Saving...' : 'Save Changes'}
                </Button>
              </CardContent>
            </Card>

            {/* Docker Info Card */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <RefreshCw className="h-5 w-5" />
                  Docker Connection Status
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <p className="text-sm font-medium">Connection</p>
                    <p className="text-sm text-muted-foreground">
                      {isLoading ? 'Checking...' : settings ? 'Connected' : 'Connected (default)'}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm font-medium">Docker Host</p>
                    <p className="text-sm text-muted-foreground font-mono">
                      {dockerHost}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Appearance Settings */}
          <TabsContent value="appearance" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Palette className="h-5 w-5" />
                  Appearance
                </CardTitle>
                <CardDescription>
                  Customize the look and feel of the application
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-2">
                  <Label>Theme</Label>
                  <Select value={theme} onValueChange={(value: 'light' | 'dark' | 'system') => setTheme(value)}>
                    <SelectTrigger className="w-[200px]">
                      <SelectValue placeholder="Select theme" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="light">Light</SelectItem>
                      <SelectItem value="dark">Dark</SelectItem>
                      <SelectItem value="system">System</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-sm text-muted-foreground">
                    Choose your preferred color scheme
                  </p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Notification Settings */}
          <TabsContent value="notifications" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Bell className="h-5 w-5" />
                  Notifications
                </CardTitle>
                <CardDescription>
                  Configure how you receive notifications about Docker events
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label>Enable Notifications</Label>
                    <p className="text-sm text-muted-foreground">
                      Receive notifications about important events
                    </p>
                  </div>
                  <Switch
                    checked={notificationsEnabled}
                    onCheckedChange={setNotificationsEnabled}
                  />
                </div>

                <Separator />

                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label>Container Events</Label>
                    <p className="text-sm text-muted-foreground">
                      Get notified when containers start, stop, or crash
                    </p>
                  </div>
                  <Switch
                    checked={containerEvents}
                    onCheckedChange={setContainerEvents}
                    disabled={!notificationsEnabled}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label>System Alerts</Label>
                    <p className="text-sm text-muted-foreground">
                      Receive alerts about system resource usage
                    </p>
                  </div>
                  <Switch
                    checked={systemAlerts}
                    onCheckedChange={setSystemAlerts}
                    disabled={!notificationsEnabled}
                  />
                </div>

                <Separator />

                <Button onClick={handleSaveSettings} disabled={saveSettingsMutation.isPending}>
                  <Save className="mr-2 h-4 w-4" />
                  {saveSettingsMutation.isPending ? 'Saving...' : 'Save Changes'}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Security Settings */}
          <TabsContent value="security" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-5 w-5" />
                  Security
                </CardTitle>
                <CardDescription>
                  Manage security and authentication settings
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="sessionTimeout">Session Timeout (minutes)</Label>
                  <Select value={sessionTimeout} onValueChange={setSessionTimeout}>
                    <SelectTrigger className="w-[200px]">
                      <SelectValue placeholder="Select timeout" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="15">15 minutes</SelectItem>
                      <SelectItem value="30">30 minutes</SelectItem>
                      <SelectItem value="60">1 hour</SelectItem>
                      <SelectItem value="120">2 hours</SelectItem>
                      <SelectItem value="480">8 hours</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-sm text-muted-foreground">
                    Automatically log out after this period of inactivity
                  </p>
                </div>

                <Separator />

                <Button onClick={handleSaveSettings} disabled={saveSettingsMutation.isPending}>
                  <Save className="mr-2 h-4 w-4" />
                  {saveSettingsMutation.isPending ? 'Saving...' : 'Save Changes'}
                </Button>
              </CardContent>
            </Card>

            {/* Profile Card */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="h-5 w-5" />
                  Profile
                </CardTitle>
                <CardDescription>
                  Your account information
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <p className="text-sm font-medium">Username</p>
                    <p className="text-sm text-muted-foreground">{user?.username || 'N/A'}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium">Email</p>
                    <p className="text-sm text-muted-foreground">{user?.email || 'N/A'}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium">Role</p>
                    <p className="text-sm text-muted-foreground capitalize">{user?.role || 'N/A'}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  );
}
