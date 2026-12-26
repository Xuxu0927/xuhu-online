import {readCollection} from '@/lib/content';
import Navbar from '../../components/Navbar';
import PageTransition from '../../components/PageTransition';
import ProjectsBoard from './ProjectsBoard';
import {runtimeSiteConfig as siteConfig} from "@/lib/content";

export function generateMetadata(){ return {
  title: "项目矩阵 | " + siteConfig.title,
  description: "开源项目与代码仓库展示",
}; }

export default function ProjectsPage() {
  return (
    <div className="min-h-screen relative pb-20">
      <Navbar />
      <PageTransition>
        <div>
          <ProjectsBoard projectsData={readCollection('projects')} />
        </div>
      </PageTransition>
    </div>
  );
}
export const revalidate=60;
