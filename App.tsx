import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import Inter_400Regular from '@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf';
import Inter_500Medium from '@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf';
import Inter_600SemiBold from '@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf';
import Inter_700Bold from '@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf';
import Inter_800ExtraBold from '@expo-google-fonts/inter/800ExtraBold/Inter_800ExtraBold.ttf';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { HomeScreen } from './src/features/home/HomeScreen';
import { DesignWorkspace } from './src/features/design/DesignWorkspace';
import { MotionWorkspace } from './src/features/motion/MotionWorkspace';
import { createProject, syncProject, type Project } from './src/domain/project/project';
import { createId } from './src/domain/design/document';
import { loadProjects, sanitizeProjects, saveProjects } from './src/storage/persistence';

type Mode = 'home' | 'design' | 'motion';

export default function App() {
  const [fontsLoaded] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold });
  const [projects, setProjects] = useState<Project[]>(() => loadProjects());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('home');
  const active = projects.find((p) => p.id === activeId) ?? null;

  useEffect(() => { saveProjects(projects); }, [projects]); // autosave (debounce unnecessary at this scale)

  const patchActive = (fn: (p: Project) => Project) => active && setProjects((ps) => ps.map((p) => (p.id === active.id ? fn(p) : p)));
  const create = () => { const p = createProject(); setProjects((ps) => [p, ...ps]); setActiveId(p.id); setMode('design'); };
  const open = (id: string) => { setActiveId(id); setMode('design'); };

  if (!fontsLoaded) return null;

  if (mode !== 'home' && active) {
    return (<View style={{ flex: 1 }}><StatusBar style="dark" />
      {mode === 'design'
        ? <DesignWorkspace doc={active.design} projectName={active.name} onChange={(design) => patchActive((p) => ({ ...p, design, updatedAt: Date.now() }))} onBack={() => setMode('home')} onMotion={() => { patchActive((p) => syncProject(p)); setMode('motion'); }} />
        : <MotionWorkspace project={active} onChange={(next) => setProjects((ps) => ps.map((p) => (p.id === next.id ? next : p)))} onBack={() => setMode('home')} onDesign={() => setMode('design')} />}
    </View>);
  }
  const importProjects = (incoming: unknown): number => {
    const clean = sanitizeProjects(incoming);
    if (!clean.length) return 0;
    setProjects((ps) => {
      const taken = new Set(ps.map((p) => p.id));
      const merged = clean.map((p) => (taken.has(p.id) ? { ...p, id: createId('project') } : p));
      return [...merged, ...ps];
    });
    return clean.length;
  };
  return (<View style={{ flex: 1 }}><StatusBar style="dark" /><HomeScreen projects={projects} onOpen={open} onCreate={create}
    onDuplicate={(id) => { const src = projects.find((p) => p.id === id); if (!src) return; const copy: Project = { ...JSON.parse(JSON.stringify(src)), id: createId('project'), name: src.name + ' copy', updatedAt: Date.now() }; setProjects((ps) => [copy, ...ps]); }}
    onDelete={(id) => setProjects((ps) => ps.filter((p) => p.id !== id))}
    onRename={(id, name) => setProjects((ps) => ps.map((p) => (p.id === id ? { ...p, name, updatedAt: Date.now() } : p)))}
    onImport={importProjects} /></View>);
}
