import {readCollection} from '@/lib/content';
import Navbar from '../../components/Navbar';
import PageTransition from '../../components/PageTransition';
import FriendsBoard from './FriendsBoard';
import {runtimeSiteConfig as siteConfig} from "@/lib/content";

export function generateMetadata(){ return {
  title: "友链 | " + siteConfig.title,
  description: "赛博空间里的有趣灵魂",
}; }

export default function FriendsPage() {
  return (
    <div className="min-h-screen relative pb-20">
      <Navbar />
      <PageTransition>
        <div>
          <FriendsBoard friendsData={readCollection('friends')} />
        </div>
      </PageTransition>
    </div>
  );
}
export const revalidate=60;
