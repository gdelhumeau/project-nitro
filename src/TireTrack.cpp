// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : TireTrack.cpp
//  Description : 
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

#include "TireTrack.h"

/************************************************************************/
/* Constructor                                                          */
/************************************************************************/
TireTrackManager::TireTrackManager()
{

}

/************************************************************************/
/* Init                                                                 */
/************************************************************************/
void TireTrackManager::init(Screen & screen)
{
	_tire_tracks.clear();
	_trace = CL_Sprite(screen.get_gc(), "resources/trace.png");
}

/************************************************************************/
/* Add a tire track                                                     */
/************************************************************************/
void TireTrackManager::add(TireTrack t)
{
	if(_tire_tracks.size()>0)
	{	
		b2Vec2 d = t.get_pos() - _tire_tracks[_tire_tracks.size()-1].get_pos();
		//if(d.Length() > 2.0f)
		{
			_tire_tracks.push_back(t);
		}
	}
	else
	{
		_tire_tracks.push_back(t);
	}
}

/************************************************************************/
/* Draw tire tracks                                                     */
/************************************************************************/
void TireTrackManager::draw(Screen & screen, float scroll_x, float scroll_y, b2Vec2 car_pos)
{
	float old_angle = 0;
	for(unsigned int i=1; i<_tire_tracks.size(); ++i)
	{
		//b2Vec2 oldpos = _tire_tracks[i-1].get_pos();
		b2Vec2 newpos = _tire_tracks[i].get_pos();
		b2Vec2 d = newpos - car_pos;


		/*float rho = d.Length();*/

// 		if(rho > 10 || (newpos - car_pos).Length()>100)
// 		{
// 			old_angle = 0;
// 		}
// 		else
// 		{
// 			float alpha = acos(d.x / rho);
// 			if(abs(newpos.y - (oldpos.y + sin(alpha)* rho))>1)
// 			{
// 				alpha = -alpha;
// 			}
// 
// 			float w = 5;
// 			float cos_old = cosf(old_angle);
// 			float sin_old = sinf(old_angle);
// 			float cos_a = cosf(alpha);
// 			float sin_a = sinf(alpha);

		
			/*if()*/
		//	CL_Colorf color(0.4f, 0.4f, 0.4f, _tire_tracks[i].get_m());

// 			CL_Draw::fill(screen.get_gc(), 
// 				newpos.x*10 - scroll_x, -newpos.y*10 - scroll_y,
// 				newpos.x*10 - scroll_x+6, -newpos.y*10 - scroll_y+6,
// 				color);

// 			CL_Draw::circle(screen.get_gc(),
// 				newpos.x*10 - scroll_x, -newpos.y*10 - scroll_y,
// 				3,
// 				color);

		if(d.Length() < 200)
		{
 			_trace.set_alpha(_tire_tracks[i].get_m());
 			_trace.draw(screen.get_gc(), newpos.x*10.0f - scroll_x, -newpos.y*10.0f - scroll_y);
		}

// 			CL_Draw::triangle(screen.get_gc(),
// 				CL_Pointf(oldpos.x*10 - scroll_x, -oldpos.y*10 - scroll_y), 
// 				CL_Pointf(newpos.x*10 - scroll_x, -newpos.y*10 - scroll_y),
// 				CL_Pointf(oldpos.x*10+w*cos_old-scroll_x, -oldpos.y*10+w*sin_old-scroll_y),
// 				color);
// 			CL_Draw::triangle(screen.get_gc(),
// 				CL_Pointf(oldpos.x*10+w*cos_old-scroll_x,-oldpos.y*10+w*sin_old-scroll_y), 
// 				CL_Pointf(newpos.x*10 - scroll_x, -newpos.y*10 - scroll_y),
// 				CL_Pointf(newpos.x*10+w*cos_a - scroll_x,-newpos.y*10+w*sin_a-scroll_y),
// 				color);

			//old_angle = alpha;
		//}
	}
}

/************************************************************************/
/* Update                                                               */
/************************************************************************/
void TireTrackManager::update(b2Vec2 car_pos, float delta_time)
{
	for(unsigned int i=0; i<_tire_tracks.size(); ++i)
	{
		_tire_tracks[i].update(delta_time);
	}

	std::vector<TireTrack>::iterator it = _tire_tracks.begin();
	while(it != _tire_tracks.end())
	{				
		TireTrack t = *it;
		b2Vec2 d = car_pos - t.get_pos();
		if(d.Length()>150 || t.get_m() == 0)
		{
			it = _tire_tracks.erase(it);
		}
		else
		{
			it++;
		}
	}


	while(_tire_tracks.size()>100)
	{
		_tire_tracks.erase(_tire_tracks.begin());
	}
}