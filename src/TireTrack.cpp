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
			_mutex.lock();
			_tire_tracks.push_back(t);
			_mutex.unlock();
		}
	}
	else
	{
		_mutex.lock();
		_tire_tracks.push_back(t);
		_mutex.unlock();
	}
}

/************************************************************************/
/* Draw tire tracks                                                     */
/************************************************************************/
void TireTrackManager::draw(Screen & screen, float scroll_x, float scroll_y, b2Vec2 car_pos)
{
	float old_angle = 0;

	_mutex.lock();
 	std::vector<TireTrack> tiretracks = _tire_tracks;
	_mutex.unlock();
 
 	std::vector<TireTrack>::iterator it_old = tiretracks.begin();
 	std::vector<TireTrack>::iterator it_new = tiretracks.begin();
 	while(it_new != tiretracks.end() && it_old != tiretracks.end())
 	{
		TireTrack new_t = *it_new;

		b2Vec2 newpos = new_t.get_pos();
		b2Vec2 d = newpos - car_pos;

		if(d.Length() < 200)
		{
 			_trace.set_alpha(new_t.get_m());
 			_trace.draw(screen.get_gc(), newpos.x*10.0f - scroll_x, -newpos.y*10.0f - scroll_y);
		}

 		it_new++;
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
			_mutex.lock();
			it = _tire_tracks.erase(it);
			_mutex.unlock();
		}
		else
		{
			it++;
		}
	}


	if(_tire_tracks.size()>100)
	{
		_mutex.lock();

		while(_tire_tracks.size()>100)
		{
			_tire_tracks.erase(_tire_tracks.begin());
		}
		_mutex.unlock();
	}

}