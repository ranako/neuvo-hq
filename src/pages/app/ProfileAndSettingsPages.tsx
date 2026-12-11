import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RotateCcw, Sun, Moon, MapPin, Save } from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';
import { Avatar, Button, Card, DemoIndicator, PresenceLabel } from '../../components/ui';
import { PRESENCE_META } from '../../utils/helpers';
import { EntryPolicy, PresenceStatus } from '../../types';

export function ProfilePage() {
  const navigate = useNavigate();
  const {
    employees,
    currentUserId,
    departments,
    rooms,
    updateEmployee,
    setUserPresence,
    setSelectedRoomId,
    setFloor,
    pushToast,
  } = useAppStore();

  const me = employees.find((e) => e.id === currentUserId) ?? employees[0];
  const dept = departments.find((d) => d.id === me.departmentId);
  const cabin = rooms.find((r) => r.id === me.assignedCabinId);

  const [name, setName] = useState(me.name);
  const [title, setTitle] = useState(me.title);
  const [bio, setBio] = useState(me.bio);
  const [location, setLocation] = useState(me.location);
  const [timezone, setTimezone] = useState(me.timezone);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateEmployee(me.id, { name, title, bio, location, timezone });
    pushToast({ title: 'Profile updated', variant: 'success' });
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Personal Profile</h1>
        <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-0.5">
          Manage your studio identity, live presence, and digital cabin details at NEUVO HQ.
        </p>
      </div>

      <Card className="p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#E5E2DC] dark:border-[#2D302D]">
          <div className="flex items-center gap-4">
            <Avatar
              src={me.avatarUrl}
              alt={me.name}
              initials={me.initials}
              color={me.avatarColor}
              status={me.status}
              size="lg"
            />
            <div>
              <h2 className="text-base font-semibold">{me.name}</h2>
              <p className="text-xs text-[#777C78] dark:text-[#9EA39E]">
                {me.title} · {dept?.name ?? 'Studio'}
              </p>
              <div className="mt-1.5">
                <PresenceLabel status={me.status} />
              </div>
            </div>
          </div>

          {cabin && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setFloor(cabin.floor);
                setSelectedRoomId(cabin.id);
                navigate('/app/office');
              }}
            >
              <MapPin className="w-3.5 h-3.5" /> Visit {cabin.name}
            </Button>
          )}
        </div>

        {/* Presence Picker */}
        <div className="space-y-2">
          <p className="text-xs font-semibold">Current Studio Presence</p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(PRESENCE_META) as PresenceStatus[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setUserPresence(me.id, st)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                  me.status === st
                    ? 'border-[#982D35] bg-[#FDF5F5] dark:bg-[#2A1D20] text-[#982D35] dark:text-[#F5DADC] font-medium'
                    : 'border-[#E5E2DC] dark:border-[#2D302D] hover:bg-[#FAF8F4] dark:hover:bg-[#242724]'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${PRESENCE_META[st].dotClass}`} />
                {PRESENCE_META[st].label}
              </button>
            ))}
          </div>
        </div>

        {/* Profile Form */}
        <form onSubmit={handleSave} className="space-y-4 pt-2 border-t border-[#E5E2DC] dark:border-[#2D302D]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium block mb-1.5">Full name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1.5">Job title</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1.5">Location</label>
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1.5">Timezone</label>
              <input
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium block mb-1.5">Bio</label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
            />
          </div>

          <div className="flex justify-end">
            <Button type="submit">
              <Save className="w-4 h-4" /> Save Profile
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

export function SettingsPage() {
  const {
    preferences,
    updatePreferences,
    employees,
    currentUserId,
    setUserPresence,
    resetDemoData,
    pushToast,
  } = useAppStore();

  const me = employees.find((e) => e.id === currentUserId) ?? employees[0];

  const ToggleRow = ({
    label,
    description,
    checked,
    onChange,
  }: {
    label: string;
    description: string;
    checked: boolean;
    onChange: (next: boolean) => void;
  }) => (
    <div className="flex items-center justify-between gap-4 py-3.5">
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-0.5">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`w-10 h-6 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
          checked ? 'bg-[#982D35]' : 'bg-[#D6D2C9] dark:bg-[#3A3E3A]'
        }`}
      >
        <span
          className={`block w-5 h-5 rounded-full bg-white transition-transform ${
            checked ? 'translate-x-4' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
          <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-0.5">
            Personalize appearance, studio availability, notifications, floor plan, and privacy.
          </p>
        </div>
        <DemoIndicator label="Preferences saved in localStorage" />
      </div>

      {/* Appearance */}
      <Card className="p-6 space-y-4">
        <div>
          <h2 className="text-sm font-semibold">Appearance</h2>
          <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-0.5">
            Switch between the sunlit warm architectural studio theme and low-glare dark mode.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => updatePreferences({ theme: 'light' })}
            className={`p-4 rounded-xl border text-left flex items-center gap-3 cursor-pointer transition-colors ${
              preferences.theme === 'light'
                ? 'border-[#982D35] bg-[#FDF5F5] text-[#252827]'
                : 'border-[#E5E2DC] dark:border-[#2D302D]'
            }`}
          >
            <Sun className="w-4 h-4 text-[#982D35]" />
            <div>
              <p className="text-sm font-semibold">Light Studio</p>
              <p className="text-xs text-[#777C78]">Warm stone & daylight</p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => updatePreferences({ theme: 'dark' })}
            className={`p-4 rounded-xl border text-left flex items-center gap-3 cursor-pointer transition-colors ${
              preferences.theme === 'dark'
                ? 'border-[#982D35] bg-[#2A1D20] text-[#F2F1ED]'
                : 'border-[#E5E2DC] dark:border-[#2D302D]'
            }`}
          >
            <Moon className="w-4 h-4 text-[#982D35] dark:text-[#F5DADC]" />
            <div>
              <p className="text-sm font-semibold">Dark Studio</p>
              <p className="text-xs text-[#777C78] dark:text-[#9EA39E]">Evening architectural mode</p>
            </div>
          </button>
        </div>
      </Card>

      {/* Availability & Office Preferences */}
      <Card className="p-6 space-y-4">
        <h2 className="text-sm font-semibold">Availability & Office Preferences</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-medium block mb-1.5">Current presence</label>
            <select
              value={me.status}
              onChange={(e) => {
                setUserPresence(me.id, e.target.value as PresenceStatus);
                pushToast({ title: 'Presence status updated', variant: 'success' });
              }}
              className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
            >
              {(Object.keys(PRESENCE_META) as PresenceStatus[]).map((st) => (
                <option key={st} value={st}>
                  {PRESENCE_META[st].label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-medium block mb-1.5">Default cabin entry policy</label>
            <select
              value={preferences.defaultEntryPolicy}
              onChange={(e) =>
                updatePreferences({ defaultEntryPolicy: e.target.value as EntryPolicy })
              }
              className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
            >
              <option value="open">Open Door</option>
              <option value="knock">Knock Required</option>
              <option value="private">Private</option>
              <option value="dnd">Do Not Disturb</option>
            </select>
          </div>
        </div>

        <div className="divide-y divide-[#E5E2DC] dark:divide-[#2D302D] pt-2">
          <ToggleRow
            label="Compact floor plan labels"
            description="Use smaller architectural typography for dense floor plans."
            checked={preferences.compactFloorLabels}
            onChange={(v) => updatePreferences({ compactFloorLabels: v })}
          />
          <ToggleRow
            label="Show presence halos on floor plan"
            description="Display live presence and physical/remote indicators on desk portraits."
            checked={preferences.showPresenceOnFloorplan}
            onChange={(v) => updatePreferences({ showPresenceOnFloorplan: v })}
          />
        </div>
      </Card>

      {/* Notifications & Privacy */}
      <Card className="p-6">
        <h2 className="text-sm font-semibold mb-2">Notifications & Privacy</h2>
        <div className="divide-y divide-[#E5E2DC] dark:divide-[#2D302D]">
          <ToggleRow
            label="Knock alert chime (simulated)"
            description="Highlight incoming cabin knocks in the workspace overlay."
            checked={preferences.knockSounds}
            onChange={(v) => updatePreferences({ knockSounds: v })}
          />
          <ToggleRow
            label="In-app notification banners"
            description="Show toast alerts for accepted requests and direct messages."
            checked={preferences.desktopNotifications}
            onChange={(v) => updatePreferences({ desktopNotifications: v })}
          />
          <ToggleRow
            label="Allow direct messages"
            description="Let colleagues start a direct conversation from your cabin or directory card."
            checked={preferences.allowDirectMessages}
            onChange={(v) => updatePreferences({ allowDirectMessages: v })}
          />
        </div>
      </Card>

      {/* Demo Data Reset */}
      <Card className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold">Reset Local Demo Workspace</h2>
          <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-0.5">
            Restore Neuvo Haus employees, cabins, messages, and floor plan layout to default values.
          </p>
        </div>
        <Button variant="outline" onClick={resetDemoData}>
          <RotateCcw className="w-4 h-4" /> Reset Demo Data
        </Button>
      </Card>
    </div>
  );
}
